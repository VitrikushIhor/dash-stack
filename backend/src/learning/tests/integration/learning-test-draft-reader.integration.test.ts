import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import {
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import { PrismaLearningTestDraftReader } from '../../infrastructure/persistence/authoring/prisma-learning-test-draft.reader';
import { PrismaLearningTestDraftRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-draft.repository';
import type { LearningTestDraftContent } from '../../domain/tests/learning-test-content.types';
import { QUESTION_TYPE } from '../../domain/enums/question-type';

const databaseUrl = requireLearningTestDatabaseUrl('Reader');

const document = {
  schemaVersion: 1,
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Prompt text' }] }],
} as const;

function content(): LearningTestDraftContent {
  return {
    schemaVersion: 1,
    title: 'Reader test',
    description: 'Draft description',
    groups: [
      {
        groupId: 'group-second',
        title: 'Second group',
        instruction: document,
        material: document,
        questions: [
          {
            questionId: 'question-second',
            kind: QUESTION_TYPE.SINGLE_CHOICE,
            prompt: document,
            options: [
              { optionId: 'option-b', label: document },
              { optionId: 'option-a', label: document },
            ],
            solution: { correctOptionId: 'option-a' },
            explanation: document,
          },
        ],
      },
      {
        groupId: 'group-first',
        title: 'First group',
        instruction: document,
        material: document,
        questions: [
          {
            questionId: 'question-first',
            kind: QUESTION_TYPE.SINGLE_CHOICE,
            prompt: document,
            options: [{ optionId: 'only-option', label: document }],
            solution: { correctOptionId: 'only-option' },
            explanation: document,
          },
        ],
      },
    ],
  };
}

describe('Learning test draft reader PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let reader: PrismaLearningTestDraftReader;
  let repository: PrismaLearningTestDraftRepository;
  let ownerId: string;
  let testId: string;
  let lineageId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    reader = new PrismaLearningTestDraftReader(prisma);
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
    await prisma.learningTestDraft.create({ data: { testId, title: 'Initial title' } });
  });

  async function saveDraft(): Promise<void> {
    await repository.saveOwnedDraft({
      testId,
      actorUserId: ownerId,
      expectedRevision: 0,
      content: content(),
    });
  }

  async function restrictTest(liftedAt: Date | null = null): Promise<void> {
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TEST', rootLineageId: lineageId, reason: 'Reader fixture' },
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: moderationCase.id, lineageId, liftedAt },
    });
  }

  async function attachTopic(): Promise<string> {
    const topicId = randomUUID();
    await prisma.learningTopic.create({ data: { id: topicId, ownerUserId: ownerId } });
    await prisma.learningTopicDraft.create({
      data: { topicId, materials: { schemaVersion: 1, type: 'doc', content: [] } },
    });
    await prisma.learningTest.update({
      where: { id: testId },
      data: { topicId, visibility: null },
    });
    return topicId;
  }

  it('should_read_saved_content_and_preserve_group_question_and_option_order', async () => {
    await saveDraft();

    const result = await reader.getOwnedDraft({ testId, actorUserId: ownerId });

    expect(result).toEqual({
      accessRevision: 0,
      testId,
      revision: 1,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      topicId: null,
      content: content(),
    });
  });

  it('should_return_topic_membership_for_an_embedded_test_draft', async () => {
    const topicId = await attachTopic();
    await saveDraft();

    const result = await reader.getOwnedDraft({ testId, actorUserId: ownerId });

    expect(result.topicId).toBe(topicId);
  });

  it('should_return_no_visibility_for_an_embedded_test_draft', async () => {
    await attachTopic();
    await saveDraft();

    const result = await reader.getOwnedDraft({ testId, actorUserId: ownerId });

    expect(result.visibility).toBeNull();
  });

  it('should_hide_another_owners_draft', async () => {
    await expect(
      reader.getOwnedDraft({ testId, actorUserId: randomUUID() }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should_hide_a_deleted_test_draft', async () => {
    await prisma.learningTest.update({ where: { id: testId }, data: { deletedAt: new Date() } });

    await expect(reader.getOwnedDraft({ testId, actorUserId: ownerId })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('should_deny_reading_when_the_test_has_an_active_restriction', async () => {
    await restrictTest();

    await expect(reader.getOwnedDraft({ testId, actorUserId: ownerId })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('should_allow_reading_when_all_test_restrictions_are_lifted', async () => {
    await saveDraft();
    await restrictTest(new Date());

    await expect(reader.getOwnedDraft({ testId, actorUserId: ownerId })).resolves.toMatchObject({
      testId,
      revision: 1,
    });
  });

  it('should_deny_reading_when_the_parent_topic_has_an_active_restriction', async () => {
    const topicId = await attachTopic();
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TOPIC', topicId, reason: 'Reader fixture' },
    });
    await prisma.learningTopicRestriction.create({ data: { caseId: moderationCase.id, topicId } });

    await expect(reader.getOwnedDraft({ testId, actorUserId: ownerId })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('should_hide_a_draft_when_its_parent_topic_is_deleted', async () => {
    const topicId = await attachTopic();
    await prisma.learningTopic.update({ where: { id: topicId }, data: { deletedAt: new Date() } });

    await expect(reader.getOwnedDraft({ testId, actorUserId: ownerId })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('should_report_corrupt_persisted_question_configuration_as_an_internal_error', async () => {
    await saveDraft();
    await prisma.learningTestDraftQuestion.update({
      where: { testId_questionKey: { testId, questionKey: 'question-second' } },
      data: { configuration: { unexpected: true } },
    });

    await expect(reader.getOwnedDraft({ testId, actorUserId: ownerId })).rejects.toBeInstanceOf(
      InternalErrorException,
    );
  });
});
