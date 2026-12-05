import { createAuthoringClaims } from '../fixtures/learning-operation-tickets';
import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import { PrismaLearningTestDraftRepository } from '../../infrastructure/persistence/prisma-learning-test-draft.repository';
import { PrismaLearningTestPublicationRepository } from '../../infrastructure/persistence/prisma-learning-test-publication.repository';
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
    'Publication tests require the dedicated loopback learning_foundation_test database',
  );
}

function document(text: string) {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  } as const;
}

function content(title = 'Published test'): LearningTestDraftContent {
  return {
    schemaVersion: 1,
    title,
    description: 'Description',
    groups: [
      {
        groupId: 'group-1',
        title: 'Group 1',
        instruction: document('Choose one answer'),
        material: document(''),
        questions: [
          {
            questionId: 'question-1',
            kind: QUESTION_TYPE.SINGLE_CHOICE,
            prompt: document('Which option is correct?'),
            options: [
              { optionId: 'option-a', label: document('First answer') },
              { optionId: 'option-b', label: document('Second answer') },
            ],
            solution: { correctOptionId: 'option-a' },
            explanation: document('The first answer is correct'),
          },
        ],
      },
    ],
  };
}

describe('Learning test publication PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let draftRepository: PrismaLearningTestDraftRepository;
  let publicationRepository: PrismaLearningTestPublicationRepository;
  let ownerId: string;
  let testId: string;
  let lineageId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    draftRepository = new PrismaLearningTestDraftRepository(prisma);
    publicationRepository = new PrismaLearningTestPublicationRepository(prisma);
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
    await prisma.learningTestDraft.create({ data: { testId } });
  });

  async function saveDraft(draft = content(), expectedRevision = 0): Promise<number> {
    const saved = await draftRepository.saveOwnedDraft({
      testId,
      actorUserId: ownerId,
      expectedRevision,
      content: draft,
    });
    return saved.revision;
  }

  function publish(expectedRevision: number, actorUserId = ownerId) {
    return publicationRepository.publishOwnedTest({
      testId,
      actorUserId,
      expectedRevision,
      claims: createAuthoringClaims(
        { operationName: 'PUBLISH_TEST', testId, revision: expectedRevision },
        actorUserId,
      ),
    });
  }

  async function publicationState() {
    return {
      versions: await prisma.learningTestVersion.count({ where: { testId } }),
      test: await prisma.learningTest.findUniqueOrThrow({ where: { id: testId } }),
    };
  }

  it('should_create_an_immutable_version_and_set_the_current_version_on_first_publication', async () => {
    const revision = await saveDraft();

    await expect(publish(revision)).resolves.toEqual({ testId, versionNumber: 1 });

    const test = await prisma.learningTest.findUniqueOrThrow({
      where: { id: testId },
      include: {
        versions: {
          include: { groups: { include: { questions: true } } },
        },
      },
    });
    expect(test).toMatchObject({
      currentVersionId: test.versions[0].id,
      publishedAt: expect.any(Date),
      visibility: 'PRIVATE',
    });
    expect(test.versions).toHaveLength(1);
    expect(test.versions[0]).toMatchObject({
      versionNumber: 1,
      title: 'Published test',
      maxPoints: 1,
      groups: [
        {
          groupKey: 'group-1',
          position: 0,
          questions: [
            {
              questionKey: 'question-1',
              configuration: {
                options: [
                  { optionId: 'option-a', label: document('First answer') },
                  { optionId: 'option-b', label: document('Second answer') },
                ],
              },
              solution: { correctOptionId: 'option-a' },
              maxPoints: 1,
            },
          ],
        },
      ],
    });
  });

  it('should_create_a_new_version_and_preserve_the_previous_version_when_republishing', async () => {
    const firstRevision = await saveDraft();
    await publish(firstRevision);
    const first = await prisma.learningTestVersion.findFirstOrThrow({ where: { testId } });
    const firstPublishedAt = (await publicationState()).test.publishedAt;

    const secondRevision = await saveDraft(content('Updated test'), firstRevision);
    await expect(publish(secondRevision)).resolves.toEqual({ testId, versionNumber: 2 });

    const versions = await prisma.learningTestVersion.findMany({
      where: { testId },
      orderBy: { versionNumber: 'asc' },
    });
    const current = await prisma.learningTest.findUniqueOrThrow({ where: { id: testId } });
    expect(versions).toHaveLength(2);
    expect(versions[0]).toEqual(first);
    expect(versions[1].title).toBe('Updated test');
    expect(current.currentVersionId).toBe(versions[1].id);
    expect(current.publishedAt).toEqual(firstPublishedAt);
  });

  it('should_leave_publication_unchanged_when_the_expected_draft_revision_is_stale', async () => {
    await saveDraft();
    const before = await publicationState();

    await expect(publish(0)).rejects.toBeInstanceOf(ConflictException);
    expect(await publicationState()).toEqual(before);
  });

  it('should_deny_a_foreign_owner_without_creating_a_version', async () => {
    await saveDraft();
    const before = await publicationState();

    await expect(publish(1, randomUUID())).rejects.toBeInstanceOf(NotFoundException);
    expect(await publicationState()).toEqual(before);
  });

  it('should_deny_deleted_tests_without_creating_a_version', async () => {
    await saveDraft();
    await prisma.learningTest.update({ where: { id: testId }, data: { deletedAt: new Date() } });
    const before = await publicationState();

    await expect(publish(1)).rejects.toBeInstanceOf(NotFoundException);
    expect(await publicationState()).toEqual(before);
  });

  it('should_deny_tests_attached_to_a_topic_without_creating_a_version', async () => {
    await saveDraft();
    const topicId = randomUUID();
    await prisma.learningTopic.create({ data: { id: topicId, ownerUserId: ownerId } });
    await prisma.learningTest.update({
      where: { id: testId },
      data: { topicId, visibility: null },
    });
    const before = await publicationState();

    await expect(publish(1)).rejects.toBeInstanceOf(NotFoundException);
    expect(await publicationState()).toEqual(before);
  });

  it('should_deny_active_test_restrictions_without_creating_a_version', async () => {
    await saveDraft();
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TEST', rootLineageId: lineageId, reason: 'Test fixture' },
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: moderationCase.id, lineageId },
    });
    const before = await publicationState();

    await expect(publish(1)).rejects.toBeInstanceOf(ForbiddenException);
    expect(await publicationState()).toEqual(before);
  });

  it('should_roll_back_when_the_saved_draft_is_not_publishable', async () => {
    const revision = await saveDraft(content('   '));
    const before = await publicationState();

    await expect(publish(revision)).rejects.toBeInstanceOf(BadRequestException);
    expect(await publicationState()).toEqual(before);
  });
  it('should_return_one_version_when_the_same_publication_is_retried_concurrently', async () => {
    const revision = await saveDraft();
    const input = {
      testId,
      actorUserId: ownerId,
      expectedRevision: revision,
      claims: createAuthoringClaims({ operationName: 'PUBLISH_TEST', testId, revision }, ownerId),
    };
    const results = await Promise.all(
      Array.from({ length: 3 }, () => publicationRepository.publishOwnedTest(input)),
    );
    expect(results).toEqual(Array.from({ length: 3 }, () => ({ testId, versionNumber: 1 })));
    expect(await prisma.learningTestVersion.count({ where: { testId } })).toBe(1);
  });

  it('should_recheck_access_when_replaying_a_successful_publication', async () => {
    const revision = await saveDraft();
    const input = {
      testId,
      actorUserId: ownerId,
      expectedRevision: revision,
      claims: createAuthoringClaims({ operationName: 'PUBLISH_TEST', testId, revision }, ownerId),
    };
    await publicationRepository.publishOwnedTest(input);
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TEST', rootLineageId: lineageId, reason: 'Replay fixture' },
    });
    await prisma.learningTestRestriction.create({ data: { caseId: moderationCase.id, lineageId } });
    await expect(publicationRepository.publishOwnedTest(input)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(await prisma.learningTestVersion.count({ where: { testId } })).toBe(1);
  });

  it('should_reject_expired_publication_receipts_without_creating_another_version', async () => {
    const revision = await saveDraft();
    const input = {
      testId,
      actorUserId: ownerId,
      expectedRevision: revision,
      claims: createAuthoringClaims({ operationName: 'PUBLISH_TEST', testId, revision }, ownerId),
    };
    await publicationRepository.publishOwnedTest(input);
    await prisma.learningReceipt.updateMany({
      where: { operationId: input.claims.nonce },
      data: { createdAt: new Date(0), expiresAt: new Date(12 * 60 * 60 * 1000) },
    });
    await expect(publicationRepository.publishOwnedTest(input)).rejects.toThrow(
      'receipt has expired',
    );
    expect(await prisma.learningTestVersion.count({ where: { testId } })).toBe(1);
  });

  it('should_not_reexecute_expired_admission_after_receipt_cleanup', async () => {
    const revision = await saveDraft();
    const claims = createAuthoringClaims(
      { operationName: 'PUBLISH_TEST', testId, revision },
      ownerId,
    );
    const input = { testId, actorUserId: ownerId, expectedRevision: revision, claims };
    await publicationRepository.publishOwnedTest(input);
    await prisma.learningReceipt.deleteMany({ where: { operationId: claims.nonce } });
    await expect(
      publicationRepository.publishOwnedTest({
        ...input,
        claims: { ...claims, admissionDeadline: Date.now() - 1 },
      }),
    ).rejects.toThrow('ticket is invalid or expired');
    expect(await prisma.learningTestVersion.count({ where: { testId } })).toBe(1);
  });
});
