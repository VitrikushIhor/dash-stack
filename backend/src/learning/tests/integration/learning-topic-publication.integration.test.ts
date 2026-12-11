import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { PrismaLearningTestCreationRepository } from '../../infrastructure/persistence/prisma-learning-test-creation.repository';
import { PrismaLearningTestDraftRepository } from '../../infrastructure/persistence/prisma-learning-test-draft.repository';
import { PrismaLearningTopicCreationRepository } from '../../infrastructure/persistence/prisma-learning-topic-creation.repository';
import { PrismaLearningTopicDraftRepository } from '../../infrastructure/persistence/prisma-learning-topic-draft.repository';
import { PrismaLearningTopicExerciseCopyRepository } from '../../infrastructure/persistence/prisma-learning-topic-exercise-copy.repository';
import { PrismaLearningTopicPublicationRepository } from '../../infrastructure/persistence/prisma-learning-topic-publication.repository';
import { createAuthoringClaims } from '../fixtures/learning-operation-tickets';
import type { LearningTestDraftContent } from '../../domain/tests/learning-test-content.types';
import type { LearningTopicDraftContent } from '../../domain/topics/learning-topic-content.types';
import { QUESTION_TYPE } from '../../domain/enums/question-type';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { parseLearningTopicDraft } from '../../application/validation/learning-topic-draft.schema';
import { LEARNING_TOPIC_DRAFT_EXERCISE_STATUS } from '../../application/dto/learning-topic-draft-view';
import { LEARNING_OPERATION_NAME } from '../../application/ports/learning-operation-ticket.port';
import { PrismaLearningTopicDraftReader } from '../../infrastructure/persistence/prisma-learning-topic-draft.reader';

const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
if (!databaseUrl)
  throw new Error('LEARNING_TEST_DATABASE_URL is required; no application database fallback');
const target = new URL(databaseUrl);
if (
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  target.pathname !== '/learning_foundation_test'
) {
  throw new Error(
    'Topic publication tests require the dedicated loopback learning_foundation_test database',
  );
}

function document(text: string) {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  } as const;
}

function validTestContent(title = 'Future forms'): LearningTestDraftContent {
  return {
    schemaVersion: 1,
    title,
    description: 'Use future forms in context.',
    groups: [
      {
        groupId: 'group-1',
        title: 'Predictions',
        instruction: document('Choose the correct form'),
        material: document(''),
        questions: [
          {
            questionId: 'question-1',
            kind: QUESTION_TYPE.SINGLE_CHOICE,
            prompt: document('I think she ___ win.'),
            options: [
              { optionId: 'option-1', label: document('will') },
              { optionId: 'option-2', label: document('was') },
            ],
            solution: { correctOptionId: 'option-1' },
            explanation: document(''),
          },
        ],
      },
    ],
  };
}

function incompleteTestContent(): LearningTestDraftContent {
  const content = validTestContent('Incomplete test');
  const [group] = content.groups;
  const [question] = group?.questions ?? [];
  if (!group || question?.kind !== QUESTION_TYPE.SINGLE_CHOICE) {
    throw new Error('Fixture requires a single-choice question');
  }
  return {
    ...content,
    groups: [{ ...group, questions: [{ ...question, options: question.options.slice(0, 1) }] }],
  };
}

function topicContent(): LearningTopicDraftContent {
  return {
    schemaVersion: 1,
    title: 'Future forms',
    description: 'Learn and practise future forms.',
    englishLevel: 'B1',
    materials: {
      schemaVersion: 1,
      type: 'doc',
      content: [{ type: 'heading', level: 2, content: [{ type: 'text', text: 'Predictions' }] }],
    },
  };
}

describe('Learning topic publication PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let topicCreation: PrismaLearningTopicCreationRepository;
  let topicDrafts: PrismaLearningTopicDraftRepository;
  let testCreation: PrismaLearningTestCreationRepository;
  let testDrafts: PrismaLearningTestDraftRepository;
  let copy: PrismaLearningTopicExerciseCopyRepository;
  let publication: PrismaLearningTopicPublicationRepository;
  let topicDraftReader: PrismaLearningTopicDraftReader;
  let ownerUserId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    topicCreation = new PrismaLearningTopicCreationRepository(prisma);
    topicDrafts = new PrismaLearningTopicDraftRepository(prisma);
    testCreation = new PrismaLearningTestCreationRepository(prisma);
    testDrafts = new PrismaLearningTestDraftRepository(prisma);
    copy = new PrismaLearningTopicExerciseCopyRepository(prisma);
    publication = new PrismaLearningTopicPublicationRepository(prisma);
    topicDraftReader = new PrismaLearningTopicDraftReader(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerUserId = randomUUID();
    await prisma.user.create({
      data: { id: ownerUserId, email: `${ownerUserId}@example.test` },
    });
  });

  async function createDraftTopic(): Promise<{ topicId: string; revision: number }> {
    const topic = await topicCreation.createOwnedTopic({ actorUserId: ownerUserId });
    const saved = await topicDrafts.saveOwnedDraft({
      topicId: topic.topicId,
      actorUserId: ownerUserId,
      expectedRevision: topic.revision,
      content: topicContent(),
    });
    return { topicId: topic.topicId, revision: saved.revision };
  }

  it('should_round_trip_the_saved_topic_draft_through_publication_validation', async () => {
    const topic = await createDraftTopic();
    await createIncludedExercise(topic.topicId);
    const savedDraft = await prisma.learningTopicDraft.findUniqueOrThrow({
      where: { topicId: topic.topicId },
      select: {
        schemaVersion: true,
        title: true,
        description: true,
        englishLevel: true,
        materials: true,
      },
    });

    expect(parseLearningTopicDraft(savedDraft)).toEqual(topicContent());
  });

  it('should_return_current_draft_exercise_membership_for_topic_authoring', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);

    await expect(
      topicDraftReader.getOwnedDraft({ topicId: topic.topicId, actorUserId: ownerUserId }),
    ).resolves.toMatchObject({
      topicId: topic.topicId,
      revision: included.topicRevision,
      exercises: [
        {
          testId: included.testId,
          title: 'Future forms',
          draftPosition: 0,
          publishedPosition: null,
          status: LEARNING_TOPIC_DRAFT_EXERCISE_STATUS.AVAILABLE,
        },
      ],
    });
  });

  it('should_redact_restricted_exercise_titles_from_topic_draft_metadata', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);
    const test = await prisma.learningTest.findUniqueOrThrow({
      where: { id: included.testId },
      select: { lineageId: true },
    });
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TEST', rootLineageId: test.lineageId, reason: 'Test fixture' },
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: moderationCase.id, lineageId: test.lineageId },
    });

    await expect(
      topicDraftReader.getOwnedDraft({ topicId: topic.topicId, actorUserId: ownerUserId }),
    ).resolves.toMatchObject({
      exercises: [
        {
          testId: included.testId,
          title: null,
          draftPosition: 0,
          publishedPosition: null,
          status: LEARNING_TOPIC_DRAFT_EXERCISE_STATUS.RESTRICTED,
        },
      ],
    });
  });

  it('should_include_published_membership_when_an_exercise_is_pending_removal', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);
    const claims = createAuthoringClaims(
      {
        operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
        topicId: topic.topicId,
        revision: included.topicRevision,
      },
      ownerUserId,
    );
    await publication.publishOwnedTopic({
      topicId: topic.topicId,
      actorUserId: ownerUserId,
      expectedRevision: included.topicRevision,
      claims,
    });
    await prisma.$transaction([
      prisma.learningTopicDraftExercise.deleteMany({
        where: { topicId: topic.topicId, testId: included.testId },
      }),
      prisma.learningTopicDraft.update({
        where: { topicId: topic.topicId },
        data: { revision: { increment: 1 } },
      }),
    ]);

    await expect(
      topicDraftReader.getOwnedDraft({ topicId: topic.topicId, actorUserId: ownerUserId }),
    ).resolves.toMatchObject({
      exercises: [
        {
          testId: included.testId,
          title: 'Future forms',
          draftPosition: null,
          publishedPosition: 0,
          status: LEARNING_TOPIC_DRAFT_EXERCISE_STATUS.AVAILABLE,
        },
      ],
    });
  });

  async function createIncludedExercise(
    topicId: string,
    content: LearningTestDraftContent = validTestContent(),
    expectedTopicRevision = 1,
  ): Promise<{ testId: string; topicRevision: number }> {
    const source = await testCreation.createOwnedTest({ actorUserId: ownerUserId });
    await testDrafts.saveOwnedDraft({
      testId: source.testId,
      actorUserId: ownerUserId,
      expectedRevision: source.revision,
      content,
    });
    const copied = await copy.copyIntoOwnedTopic({
      actorUserId: ownerUserId,
      topicId,
      sourceTestId: source.testId,
      sourceSnapshot: 'DRAFT',
      expectedSourceRevision: 1,
      expectedTopicRevision,
      operationId: randomUUID(),
    });
    return { testId: copied.testId, topicRevision: copied.revision };
  }

  it('should_publish_topic_materials_and_exercise_versions_atomically', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);
    const claims = createAuthoringClaims(
      {
        operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
        topicId: topic.topicId,
        revision: included.topicRevision,
      },
      ownerUserId,
    );

    await expect(
      publication.publishOwnedTopic({
        topicId: topic.topicId,
        actorUserId: ownerUserId,
        expectedRevision: included.topicRevision,
        claims,
      }),
    ).resolves.toEqual({ topicId: topic.topicId, versionNumber: 1 });

    const savedTopic = await prisma.learningTopic.findUniqueOrThrow({
      where: { id: topic.topicId },
      select: { currentVersionId: true, publishedAt: true },
    });
    const publishedTest = await prisma.learningTest.findUniqueOrThrow({
      where: { id: included.testId },
      select: { topicId: true, visibility: true, publishedAt: true, currentVersionId: true },
    });
    if (savedTopic.currentVersionId === null || publishedTest.currentVersionId === null) {
      throw new Error('Successful topic publication must set the current version IDs');
    }
    const topicVersion = await prisma.learningTopicVersion.findUniqueOrThrow({
      where: { id: savedTopic.currentVersionId },
      include: { exercises: true },
    });
    const testVersion = await prisma.learningTestVersion.findUniqueOrThrow({
      where: { id: publishedTest.currentVersionId },
      include: { groups: { include: { questions: true } } },
    });
    expect(savedTopic).toMatchObject({
      publishedAt: expect.any(Date),
    });
    expect(topicVersion).toMatchObject({
      versionNumber: 1,
      title: topicContent().title,
      materials: topicContent().materials,
      exercises: [
        {
          testId: included.testId,
          testVersionId: publishedTest.currentVersionId,
          position: 0,
        },
      ],
    });
    expect(publishedTest).toMatchObject({
      topicId: topic.topicId,
      visibility: null,
      publishedAt: expect.any(Date),
    });
    expect(testVersion).toMatchObject({
      versionNumber: 1,
      groups: [{ questions: [{ kind: QUESTION_TYPE.SINGLE_CHOICE, maxPoints: 1 }] }],
    });
  });

  it('should_return_the_same_publication_for_a_replayed_ticket_without_creating_versions', async () => {
    const topic = await createDraftTopic();
    await createIncludedExercise(topic.topicId);
    const claims = createAuthoringClaims(
      { operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC, topicId: topic.topicId, revision: 2 },
      ownerUserId,
    );
    const input = {
      topicId: topic.topicId,
      actorUserId: ownerUserId,
      expectedRevision: 2,
      claims,
    };

    await publication.publishOwnedTopic(input);
    await expect(publication.publishOwnedTopic(input)).resolves.toEqual({
      topicId: topic.topicId,
      versionNumber: 1,
    });
    await expect(
      prisma.learningTopicVersion.count({ where: { topicId: topic.topicId } }),
    ).resolves.toBe(1);
  });

  it('should_detach_a_removed_published_exercise_as_private_on_topic_republication', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);
    const firstClaims = createAuthoringClaims(
      {
        operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
        topicId: topic.topicId,
        revision: included.topicRevision,
      },
      ownerUserId,
    );
    await publication.publishOwnedTopic({
      topicId: topic.topicId,
      actorUserId: ownerUserId,
      expectedRevision: included.topicRevision,
      claims: firstClaims,
    });

    await prisma.$transaction([
      prisma.learningTopicDraftExercise.deleteMany({
        where: { topicId: topic.topicId, testId: included.testId },
      }),
      prisma.learningTopicDraft.update({
        where: { topicId: topic.topicId },
        data: { revision: { increment: 1 } },
      }),
    ]);
    const nextRevision = included.topicRevision + 1;
    const secondClaims = createAuthoringClaims(
      {
        operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
        topicId: topic.topicId,
        revision: nextRevision,
      },
      ownerUserId,
    );

    await expect(
      publication.publishOwnedTopic({
        topicId: topic.topicId,
        actorUserId: ownerUserId,
        expectedRevision: nextRevision,
        claims: secondClaims,
      }),
    ).resolves.toEqual({ topicId: topic.topicId, versionNumber: 2 });
    await expect(
      prisma.learningTest.findUniqueOrThrow({ where: { id: included.testId } }),
    ).resolves.toMatchObject({
      topicId: null,
      visibility: 'PRIVATE',
      accessRevision: 1,
    });
    await expect(
      prisma.learningTopicVersion.count({ where: { topicId: topic.topicId } }),
    ).resolves.toBe(2);
  });

  it('should_roll_back_prior_exercise_versions_when_a_later_test_draft_is_invalid', async () => {
    const topic = await createDraftTopic();
    const validIncluded = await createIncludedExercise(topic.topicId);
    const invalidIncluded = await createIncludedExercise(
      topic.topicId,
      validTestContent('Incomplete test'),
      validIncluded.topicRevision,
    );
    await testDrafts.saveOwnedDraft({
      testId: invalidIncluded.testId,
      actorUserId: ownerUserId,
      expectedRevision: 0,
      content: incompleteTestContent(),
    });
    const topicDraft = await prisma.learningTopicDraft.findUniqueOrThrow({
      where: { topicId: topic.topicId },
      select: { revision: true },
    });
    const claims = createAuthoringClaims(
      {
        operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
        topicId: topic.topicId,
        revision: topicDraft.revision,
      },
      ownerUserId,
    );

    await expect(
      publication.publishOwnedTopic({
        topicId: topic.topicId,
        actorUserId: ownerUserId,
        expectedRevision: topicDraft.revision,
        claims,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      prisma.learningTopicVersion.count({ where: { topicId: topic.topicId } }),
    ).resolves.toBe(0);
    for (const testId of [validIncluded.testId, invalidIncluded.testId]) {
      await expect(prisma.learningTestVersion.count({ where: { testId } })).resolves.toBe(0);
      await expect(
        prisma.learningTest.findUniqueOrThrow({ where: { id: testId } }),
      ).resolves.toMatchObject({ currentVersionId: null });
    }
    await expect(
      prisma.learningTopic.findUniqueOrThrow({ where: { id: topic.topicId } }),
    ).resolves.toMatchObject({ currentVersionId: null, publishedAt: null });
  });

  it('should_reject_a_stale_topic_revision_before_writing_any_version', async () => {
    const topic = await createDraftTopic();
    const claims = createAuthoringClaims(
      {
        operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
        topicId: topic.topicId,
        revision: topic.revision,
      },
      ownerUserId,
    );

    await expect(
      publication.publishOwnedTopic({
        topicId: topic.topicId,
        actorUserId: ownerUserId,
        expectedRevision: topic.revision - 1,
        claims,
      }),
    ).rejects.toThrow(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
    await expect(
      prisma.learningTopicVersion.count({ where: { topicId: topic.topicId } }),
    ).resolves.toBe(0);
  });

  it('should_deny_a_restricted_topic_without_publishing_any_versions', async () => {
    const topic = await createDraftTopic();
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TOPIC', topicId: topic.topicId, reason: 'Test fixture' },
    });
    await prisma.learningTopicRestriction.create({
      data: { caseId: moderationCase.id, topicId: topic.topicId },
    });
    const claims = createAuthoringClaims(
      {
        operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
        topicId: topic.topicId,
        revision: topic.revision,
      },
      ownerUserId,
    );

    await expect(
      publication.publishOwnedTopic({
        topicId: topic.topicId,
        actorUserId: ownerUserId,
        expectedRevision: topic.revision,
        claims,
      }),
    ).rejects.toThrow(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
    await expect(
      prisma.learningTopicVersion.count({ where: { topicId: topic.topicId } }),
    ).resolves.toBe(0);
  });

  it('should_deny_a_restricted_exercise_without_publishing_any_versions', async () => {
    const topic = await createDraftTopic();
    const exercise = await createIncludedExercise(topic.topicId);
    const test = await prisma.learningTest.findUniqueOrThrow({
      where: { id: exercise.testId },
      select: { lineageId: true },
    });
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TEST', rootLineageId: test.lineageId, reason: 'Test fixture' },
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: moderationCase.id, lineageId: test.lineageId },
    });
    const claims = createAuthoringClaims(
      {
        operationName: 'PUBLISH_TOPIC',
        topicId: topic.topicId,
        revision: exercise.topicRevision,
      },
      ownerUserId,
    );

    await expect(
      publication.publishOwnedTopic({
        topicId: topic.topicId,
        actorUserId: ownerUserId,
        expectedRevision: exercise.topicRevision,
        claims,
      }),
    ).rejects.toThrow(LEARNING_ERRORS.TEST_IS_RESTRICTED);
    await expect(
      prisma.learningTopicVersion.count({ where: { topicId: topic.topicId } }),
    ).resolves.toBe(0);
    await expect(
      prisma.learningTestVersion.count({ where: { testId: exercise.testId } }),
    ).resolves.toBe(0);
  });
});
