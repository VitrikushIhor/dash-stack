import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import { PrismaLearningTestDraftRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-draft.repository';
import type { LearningTestDraftContent } from '../../domain/tests/learning-test-content.types';
import { QUESTION_TYPE } from '../../domain/enums/question-type';

const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
if (!databaseUrl)
  throw new Error('LEARNING_TEST_DATABASE_URL is required; no application database fallback');
const target = new URL(databaseUrl);
if (
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  target.pathname !== '/learning_foundation_test'
) {
  throw new Error(
    'Repository tests require the dedicated loopback learning_foundation_test database',
  );
}

const document = { schemaVersion: 1, type: 'doc', content: [] } as const;
function content(title = 'New title'): LearningTestDraftContent {
  return {
    schemaVersion: 1,
    title,
    description: 'New description',
    groups: ['g2', 'g1'].map((groupId, i) => ({
      groupId,
      title: groupId,
      instruction: document,
      material: document,
      questions: [0, 1].map((j) => ({
        questionId: `q${i}-${j}`,
        kind: QUESTION_TYPE.SINGLE_CHOICE,
        prompt: document,
        options: [],
        solution: { correctOptionId: null },
        explanation: document,
      })),
    })),
  };
}

describe('Learning draft repository PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let repository: PrismaLearningTestDraftRepository;
  let ownerId: string;
  let testId: string;
  let lineageId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    repository = new PrismaLearningTestDraftRepository(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerId = randomUUID();
    testId = randomUUID();
    lineageId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
    await prisma.learningLineage.create({ data: { id: lineageId, rootId: lineageId } });
    await prisma.learningTest.create({
      data: { id: testId, ownerUserId: ownerId, lineageId, visibility: 'PRIVATE' },
    });
    await prisma.learningTestDraft.create({ data: { testId, title: 'Old title' } });
  });

  function save(expectedRevision = 0, draft = content()) {
    return repository.saveOwnedDraft({
      testId,
      actorUserId: ownerId,
      expectedRevision,
      content: draft,
    });
  }

  async function snapshot() {
    return prisma.learningTestDraft.findUniqueOrThrow({
      where: { testId },
      include: {
        groups: {
          orderBy: { position: 'asc' },
          include: { questions: { orderBy: { position: 'asc' } } },
        },
      },
    });
  }

  async function attachTopic(withDraft = true) {
    const topicId = randomUUID();
    await prisma.learningTopic.create({ data: { id: topicId, ownerUserId: ownerId } });
    if (withDraft)
      await prisma.learningTopicDraft.create({ data: { topicId, materials: document } });
    await prisma.learningTest.update({
      where: { id: testId },
      data: { topicId, visibility: null },
    });
    return topicId;
  }

  async function restrictTest(liftedAt: Date | null = null) {
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TEST', rootLineageId: lineageId, reason: 'Test fixture' },
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: moderationCase.id, lineageId, liftedAt },
    });
  }

  it('should_replace_content_and_preserve_positions_when_saving', async () => {
    await save();
    const next = { ...content('Replacement'), groups: [content().groups[1]] };

    expect(await save(1, next)).toEqual({ testId, revision: 2 });
    const stored = await snapshot();
    expect(stored.title).toBe('Replacement');
    expect(stored.description).toBe('New description');
    expect(stored.groups.map((g) => [g.groupKey, g.position])).toEqual([['g1', 0]]);
    expect(stored.groups[0].questions.map((q) => [q.questionKey, q.position])).toEqual([
      ['q1-0', 0],
      ['q1-1', 1],
    ]);
    expect(stored.groups[0].questions[0]).toMatchObject({
      prompt: document,
      configuration: { options: [] },
      solution: { correctOptionId: null },
      explanation: document,
    });
  });

  it('should_remove_old_groups_and_questions_when_saving_an_empty_draft', async () => {
    await save();

    await save(1, { ...content(), groups: [] });

    expect((await snapshot()).groups).toEqual([]);
    expect(await prisma.learningTestDraftQuestion.count({ where: { testId } })).toBe(0);
  });

  it('should_preserve_content_when_revision_is_stale', async () => {
    await save();
    const before = await snapshot();

    await expect(save(0, content('Stale'))).rejects.toBeInstanceOf(ConflictException);
    expect(await snapshot()).toEqual(before);
  });

  it('should_allow_exactly_one_save_when_two_writers_share_a_revision', async () => {
    const results = await Promise.allSettled([
      save(0, content('First')),
      save(0, content('Second')),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    if (!rejected || rejected.status !== 'rejected') throw new Error('Expected a rejected writer');
    expect(rejected.reason).toBeInstanceOf(ConflictException);
    expect((await snapshot()).revision).toBe(1);
    expect((await snapshot()).groups).toHaveLength(2);
  });

  it('should_deny_a_foreign_owner_without_writing', async () => {
    const before = await snapshot();

    await expect(
      repository.saveOwnedDraft({
        testId,
        actorUserId: 'another-owner',
        expectedRevision: 0,
        content: content(),
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(await snapshot()).toEqual(before);
  });

  it('should_deny_deleted_tests_without_writing', async () => {
    await prisma.learningTest.update({ where: { id: testId }, data: { deletedAt: new Date() } });
    const before = await snapshot();

    await expect(save()).rejects.toBeInstanceOf(NotFoundException);
    expect(await snapshot()).toEqual(before);
  });

  it('should_deny_active_test_restrictions_before_revision_conflicts', async () => {
    await restrictTest();
    const before = await snapshot();

    await expect(save(99)).rejects.toBeInstanceOf(ForbiddenException);
    expect(await snapshot()).toEqual(before);
  });

  it('should_allow_saving_when_a_test_restriction_was_lifted', async () => {
    await restrictTest(new Date());

    await expect(save()).resolves.toEqual({ testId, revision: 1 });
  });

  it('should_keep_other_active_restrictions_when_one_was_lifted', async () => {
    await restrictTest(new Date());
    await restrictTest();

    await expect(save()).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('should_increment_topic_draft_revision_when_saving_an_exercise', async () => {
    const topicId = await attachTopic();

    await save();

    expect(
      (await prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId } })).revision,
    ).toBe(1);
    expect((await snapshot()).revision).toBe(1);
  });

  it('should_roll_back_all_content_changes_when_the_topic_draft_is_missing', async () => {
    await save();
    await attachTopic(false);
    const before = await snapshot();

    await expect(save(1, content('Must roll back'))).rejects.toBeInstanceOf(ConflictException);
    expect(await snapshot()).toEqual(before);
  });

  it('should_deny_deleted_topics_without_writing', async () => {
    const topicId = await attachTopic();
    await prisma.learningTopic.update({ where: { id: topicId }, data: { deletedAt: new Date() } });
    const before = await snapshot();

    await expect(save()).rejects.toBeInstanceOf(NotFoundException);
    expect(await snapshot()).toEqual(before);
  });

  it('should_deny_active_topic_restrictions_without_changing_either_revision', async () => {
    const topicId = await attachTopic();
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TOPIC', topicId, reason: 'Test fixture' },
    });
    await prisma.learningTopicRestriction.create({ data: { caseId: moderationCase.id, topicId } });
    const before = await snapshot();

    await expect(save(99)).rejects.toBeInstanceOf(ForbiddenException);
    expect(await snapshot()).toEqual(before);
    expect(
      (await prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId } })).revision,
    ).toBe(0);
  });

  it('should_preserve_published_versions_when_saving_a_draft', async () => {
    const version = await prisma.learningTestVersion.create({
      data: { testId, versionNumber: 1, scoringVersion: 1, maxPoints: 1, title: 'Published' },
    });
    await prisma.learningTest.update({
      where: { id: testId },
      data: { currentVersionId: version.id },
    });

    await save();

    expect(
      await prisma.learningTestVersion.findUniqueOrThrow({ where: { id: version.id } }),
    ).toEqual(version);
    expect(
      (await prisma.learningTest.findUniqueOrThrow({ where: { id: testId } })).currentVersionId,
    ).toBe(version.id);
  });
});
