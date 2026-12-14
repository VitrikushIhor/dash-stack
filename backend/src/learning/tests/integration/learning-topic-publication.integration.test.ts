import { randomUUID } from 'node:crypto';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT } from '../../application/ports/authoring/learning-topic-exercise-removal.repository.port';
import { LEARNING_TOPIC_EXERCISE_REMOVAL } from '../../application/commands/authoring/remove-learning-topic-exercise.command';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '../../../common/exceptions/domain.exception';
import { PrismaLearningTestCreationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-creation.repository';
import { PrismaLearningTestDraftRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-draft.repository';
import { PrismaLearningTopicCreationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-creation.repository';
import { PrismaLearningTopicDraftRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-draft.repository';
import { PrismaLearningTopicExerciseCopyRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-exercise-copy.repository';
import { PrismaLearningTopicPublicationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-publication.repository';
import { createAuthoringClaims } from '../fixtures/learning-operation-tickets';
import type { LearningTestDraftContent } from '../../domain/tests/learning-test-content.types';
import type { LearningTopicDraftContent } from '../../domain/topics/learning-topic-content.types';
import { QUESTION_TYPE } from '../../domain/enums/question-type';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { parseLearningTopicDraft } from '../../application/validation/authoring/learning-topic-draft.schema';
import { LEARNING_TOPIC_DRAFT_EXERCISE_STATUS } from '../../application/dto/authoring/learning-topic-draft-view';
import { LEARNING_OPERATION_NAME } from '../../application/ports/learning-operation-ticket.port';
import { PrismaLearningTopicDraftReader } from '../../infrastructure/persistence/authoring/prisma-learning-topic-draft.reader';
import { PrismaLearningTopicExerciseRemovalRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-exercise-removal.repository';
import { PrismaLearningMediaRepository } from '../../infrastructure/persistence/media/prisma-learning-media.repository';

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
  let exerciseRemoval: PrismaLearningTopicExerciseRemovalRepository;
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
    exerciseRemoval = new PrismaLearningTopicExerciseRemovalRepository(prisma);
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

  it('should_copy_only_an_exercise_in_the_selected_current_publication', async () => {
    const sourceOwnerUserId = randomUUID();
    await prisma.user.create({
      data: { id: sourceOwnerUserId, email: `${sourceOwnerUserId}@example.test` },
    });
    const createdSourceTopic = await topicCreation.createOwnedTopic({
      actorUserId: sourceOwnerUserId,
    });
    const savedSourceTopic = await topicDrafts.saveOwnedDraft({
      topicId: createdSourceTopic.topicId,
      actorUserId: sourceOwnerUserId,
      expectedRevision: createdSourceTopic.revision,
      content: topicContent(),
    });
    const sourceTopic = {
      topicId: createdSourceTopic.topicId,
      revision: savedSourceTopic.revision,
    };
    const sourceExercise = await createIncludedExercise(
      sourceTopic.topicId,
      validTestContent(),
      sourceTopic.revision,
      sourceOwnerUserId,
    );
    await publication.publishOwnedTopic({
      topicId: sourceTopic.topicId,
      actorUserId: sourceOwnerUserId,
      expectedRevision: sourceExercise.topicRevision,
      claims: createAuthoringClaims(
        {
          operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
          topicId: sourceTopic.topicId,
          revision: sourceExercise.topicRevision,
        },
        sourceOwnerUserId,
      ),
    });
    await prisma.learningTopic.update({
      where: { id: sourceTopic.topicId },
      data: { visibility: 'PUBLIC' },
    });
    const sourceVersion = await prisma.learningTest.findUniqueOrThrow({
      where: { id: sourceExercise.testId },
      select: { currentVersionId: true },
    });
    if (sourceVersion.currentVersionId === null) {
      throw new Error('Expected the published exercise to have a current version');
    }
    const assetId = randomUUID();
    await prisma.learningAsset.create({
      data: {
        id: assetId,
        storageKey: `learning/${assetId}`,
        uploaderUserId: sourceOwnerUserId,
        mimeType: 'image/png',
        byteSize: 5n,
        width: 2,
        height: 3,
        state: 'READY',
        leaseExpiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.learningMediaUse.create({
      data: { assetId, testVersionId: sourceVersion.currentVersionId },
    });

    const destination = await createDraftTopic();
    const copied = await copy.copyPublishedTopicExerciseIntoOwnedTopic({
      actorUserId: ownerUserId,
      destinationTopicId: destination.topicId,
      sourceTopicId: sourceTopic.topicId,
      sourceTopicVersion: 1,
      sourceTestId: sourceExercise.testId,
      expectedDestinationRevision: destination.revision,
      operationId: randomUUID(),
    });

    expect(copied).toMatchObject({ topicId: destination.topicId, revision: 2 });
    expect(copied.testId).not.toBe(sourceExercise.testId);
    await expect(
      prisma.learningTest.findUniqueOrThrow({
        where: { id: copied.testId },
        select: {
          ownerUserId: true,
          topicId: true,
          draft: { select: { title: true } },
        },
      }),
    ).resolves.toEqual({
      ownerUserId,
      topicId: destination.topicId,
      draft: { title: 'Future forms' },
    });
    await expect(
      prisma.learningMediaUse.findUnique({
        where: { assetId_testDraftId: { assetId, testDraftId: copied.testId } },
        select: { assetId: true, testDraftId: true },
      }),
    ).resolves.toEqual({ assetId, testDraftId: copied.testId });
    await prisma.learningTest.update({
      where: { id: sourceExercise.testId },
      data: { deletedAt: new Date() },
    });
    await expect(
      new PrismaLearningMediaRepository(prisma).findReadableOwned({
        assetId,
        actorUserId: ownerUserId,
      }),
    ).resolves.toMatchObject({ id: assetId, storageKey: `learning/${assetId}` });
  });

  it('should_reject_copying_from_a_topic_publication_that_is_no_longer_current', async () => {
    const sourceTopic = await createDraftTopic();
    const sourceExercise = await createIncludedExercise(sourceTopic.topicId);
    await publication.publishOwnedTopic({
      topicId: sourceTopic.topicId,
      actorUserId: ownerUserId,
      expectedRevision: sourceExercise.topicRevision,
      claims: createAuthoringClaims(
        {
          operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
          topicId: sourceTopic.topicId,
          revision: sourceExercise.topicRevision,
        },
        ownerUserId,
      ),
    });
    await prisma.learningTopic.update({
      where: { id: sourceTopic.topicId },
      data: { visibility: 'PUBLIC' },
    });
    const updatedSource = await topicDrafts.saveOwnedDraft({
      topicId: sourceTopic.topicId,
      actorUserId: ownerUserId,
      expectedRevision: sourceExercise.topicRevision,
      content: { ...topicContent(), title: 'Updated topic' },
    });
    await publication.publishOwnedTopic({
      topicId: sourceTopic.topicId,
      actorUserId: ownerUserId,
      expectedRevision: updatedSource.revision,
      claims: createAuthoringClaims(
        {
          operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
          topicId: sourceTopic.topicId,
          revision: updatedSource.revision,
        },
        ownerUserId,
      ),
    });

    const destination = await createDraftTopic();
    await expect(
      copy.copyPublishedTopicExerciseIntoOwnedTopic({
        actorUserId: ownerUserId,
        destinationTopicId: destination.topicId,
        sourceTopicId: sourceTopic.topicId,
        sourceTopicVersion: 1,
        sourceTestId: sourceExercise.testId,
        expectedDestinationRevision: destination.revision,
        operationId: randomUUID(),
      }),
    ).rejects.toThrow(LEARNING_ERRORS.LEARNING_TOPIC_SOURCE_VERSION_CONFLICT);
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
    exerciseOwnerUserId = ownerUserId,
  ): Promise<{ testId: string; topicRevision: number }> {
    const source = await testCreation.createOwnedTest({ actorUserId: exerciseOwnerUserId });
    await testDrafts.saveOwnedDraft({
      testId: source.testId,
      actorUserId: exerciseOwnerUserId,
      expectedRevision: source.revision,
      content,
    });
    const copied = await copy.copyIntoOwnedTopic({
      actorUserId: exerciseOwnerUserId,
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
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      accessRevision: 1,
    });
    await expect(
      prisma.learningTopicVersion.count({ where: { topicId: topic.topicId } }),
    ).resolves.toBe(2);
  });

  it('should_keep_a_never_published_removed_exercise_as_a_private_standalone_test', async () => {
    const topic = await createDraftTopic();
    const first = await createIncludedExercise(topic.topicId);
    const second = await createIncludedExercise(
      topic.topicId,
      validTestContent('Second'),
      first.topicRevision,
    );
    const operationId = randomUUID();

    const result = await exerciseRemoval.removeFromOwnedTopic({
      actorUserId: ownerUserId,
      topicId: topic.topicId,
      testId: first.testId,
      expectedRevision: second.topicRevision,
      choice: LEARNING_TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE,
      operationId,
    });

    expect(result).toEqual({
      topicId: topic.topicId,
      testId: first.testId,
      revision: second.topicRevision + 1,
      result: LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.KEPT_PRIVATE,
    });
    await expect(
      prisma.learningTest.findUniqueOrThrow({ where: { id: first.testId } }),
    ).resolves.toMatchObject({
      topicId: null,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      deletedAt: null,
      accessRevision: 1,
    });
    await expect(
      prisma.learningTopicDraftExercise.findMany({
        where: { topicId: topic.topicId },
        orderBy: { position: 'asc' },
        select: { testId: true, position: true },
      }),
    ).resolves.toEqual([{ testId: second.testId, position: 0 }]);
    await expect(
      exerciseRemoval.removeFromOwnedTopic({
        actorUserId: ownerUserId,
        topicId: topic.topicId,
        testId: first.testId,
        expectedRevision: second.topicRevision,
        choice: LEARNING_TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE,
        operationId,
      }),
    ).resolves.toEqual(result);
  });

  it('should_soft_delete_a_never_published_removed_exercise', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);

    await expect(
      exerciseRemoval.removeFromOwnedTopic({
        actorUserId: ownerUserId,
        topicId: topic.topicId,
        testId: included.testId,
        expectedRevision: included.topicRevision,
        choice: LEARNING_TOPIC_EXERCISE_REMOVAL.DELETE,
        operationId: randomUUID(),
      }),
    ).resolves.toMatchObject({
      result: LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.DELETED,
      revision: included.topicRevision + 1,
    });
    await expect(
      prisma.learningTest.findUniqueOrThrow({ where: { id: included.testId } }),
    ).resolves.toMatchObject({
      topicId: null,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      deletedAt: expect.any(Date),
    });
    await expect(
      prisma.learningTopicDraftExercise.count({
        where: { topicId: topic.topicId, testId: included.testId },
      }),
    ).resolves.toBe(0);
  });

  it('should_only_remove_a_published_exercise_from_the_draft_until_topic_republication', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);
    const secondIncluded = await createIncludedExercise(
      topic.topicId,
      validTestContent(),
      included.topicRevision,
    );
    const publishClaims = createAuthoringClaims(
      {
        operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
        topicId: topic.topicId,
        revision: secondIncluded.topicRevision,
      },
      ownerUserId,
    );
    await publication.publishOwnedTopic({
      topicId: topic.topicId,
      actorUserId: ownerUserId,
      expectedRevision: secondIncluded.topicRevision,
      claims: publishClaims,
    });

    await expect(
      exerciseRemoval.removeFromOwnedTopic({
        actorUserId: ownerUserId,
        topicId: topic.topicId,
        testId: included.testId,
        expectedRevision: secondIncluded.topicRevision,
        choice: LEARNING_TOPIC_EXERCISE_REMOVAL.DELETE,
        operationId: randomUUID(),
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    const result = await exerciseRemoval.removeFromOwnedTopic({
      actorUserId: ownerUserId,
      topicId: topic.topicId,
      testId: included.testId,
      expectedRevision: secondIncluded.topicRevision,
      choice: LEARNING_TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE,
      operationId: randomUUID(),
    });

    expect(result).toMatchObject({
      result: LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.REMOVED_FROM_DRAFT,
    });
    await expect(
      prisma.learningTest.findUniqueOrThrow({ where: { id: included.testId } }),
    ).resolves.toMatchObject({ topicId: topic.topicId, visibility: null, deletedAt: null });
    await expect(
      prisma.learningTopicVersionExercise.count({
        where: { topicVersion: { topicId: topic.topicId }, testId: included.testId },
      }),
    ).resolves.toBe(1);
  });

  it('should_restore_a_pending_published_exercise_to_the_draft_without_changing_the_publication', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);
    const secondIncluded = await createIncludedExercise(
      topic.topicId,
      validTestContent(),
      included.topicRevision,
    );
    const publishClaims = createAuthoringClaims(
      {
        operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
        topicId: topic.topicId,
        revision: secondIncluded.topicRevision,
      },
      ownerUserId,
    );
    await publication.publishOwnedTopic({
      topicId: topic.topicId,
      actorUserId: ownerUserId,
      expectedRevision: secondIncluded.topicRevision,
      claims: publishClaims,
    });
    const removed = await exerciseRemoval.removeFromOwnedTopic({
      actorUserId: ownerUserId,
      topicId: topic.topicId,
      testId: included.testId,
      expectedRevision: secondIncluded.topicRevision,
      choice: LEARNING_TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE,
      operationId: randomUUID(),
    });
    const restoreInput = {
      actorUserId: ownerUserId,
      topicId: topic.topicId,
      testId: included.testId,
      expectedRevision: removed.revision,
      operationId: randomUUID(),
    };

    const restored = await exerciseRemoval.restoreToOwnedTopic(restoreInput);

    expect(restored).toMatchObject({
      topicId: topic.topicId,
      testId: included.testId,
      revision: removed.revision + 1,
    });
    await expect(
      prisma.learningTopicDraftExercise.findUniqueOrThrow({
        where: { topicId_testId: { topicId: topic.topicId, testId: included.testId } },
      }),
    ).resolves.toMatchObject({ position: 1 });
    await expect(
      prisma.learningTopicVersionExercise.count({
        where: { topicVersion: { topicId: topic.topicId }, testId: included.testId },
      }),
    ).resolves.toBe(1);
    await expect(exerciseRemoval.restoreToOwnedTopic(restoreInput)).resolves.toEqual(restored);
  });

  it('should_replay_a_concurrent_duplicate_removal_after_the_first_request_commits', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);
    const input = {
      actorUserId: ownerUserId,
      topicId: topic.topicId,
      testId: included.testId,
      expectedRevision: included.topicRevision,
      choice: LEARNING_TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE,
      operationId: randomUUID(),
    };

    const [first, second] = await Promise.all([
      exerciseRemoval.removeFromOwnedTopic(input),
      exerciseRemoval.removeFromOwnedTopic(input),
    ]);

    expect(first).toEqual(second);
    await expect(
      prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId: topic.topicId } }),
    ).resolves.toMatchObject({ revision: included.topicRevision + 1 });
    await expect(
      prisma.learningReceipt.count({
        where: { operationName: 'REMOVE_TOPIC_EXERCISE', operationId: input.operationId },
      }),
    ).resolves.toBe(1);
  });

  it('should_serialize_publication_and_delete_removal_without_partial_state', async () => {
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

    const outcomes = await Promise.allSettled([
      publication.publishOwnedTopic({
        topicId: topic.topicId,
        actorUserId: ownerUserId,
        expectedRevision: included.topicRevision,
        claims,
      }),
      exerciseRemoval.removeFromOwnedTopic({
        actorUserId: ownerUserId,
        topicId: topic.topicId,
        testId: included.testId,
        expectedRevision: included.topicRevision,
        choice: LEARNING_TOPIC_EXERCISE_REMOVAL.DELETE,
        operationId: randomUUID(),
      }),
    ]);
    const publicationOutcome = outcomes[0];
    const removalOutcome = outcomes[1];
    expect(publicationOutcome).toBeDefined();
    expect(removalOutcome).toBeDefined();
    if (publicationOutcome?.status === 'fulfilled') {
      expect(removalOutcome?.status).toBe('rejected');
      if (removalOutcome?.status === 'rejected') {
        expect(removalOutcome.reason).toBeInstanceOf(ConflictException);
      }
      await expect(
        prisma.learningTopicVersionExercise.count({
          where: { topicVersion: { topicId: topic.topicId }, testId: included.testId },
        }),
      ).resolves.toBe(1);
      await expect(
        prisma.learningTopicDraftExercise.count({
          where: { topicId: topic.topicId, testId: included.testId },
        }),
      ).resolves.toBe(1);
      await expect(
        prisma.learningTest.findUniqueOrThrow({ where: { id: included.testId } }),
      ).resolves.toMatchObject({ topicId: topic.topicId, deletedAt: null });
      return;
    }

    expect(publicationOutcome?.status).toBe('rejected');
    if (publicationOutcome?.status === 'rejected') {
      expect(publicationOutcome.reason).toBeInstanceOf(ConflictException);
    }
    expect(removalOutcome?.status).toBe('fulfilled');
    await expect(
      prisma.learningTopicVersion.count({ where: { topicId: topic.topicId } }),
    ).resolves.toBe(0);
    await expect(
      prisma.learningTopicDraftExercise.count({
        where: { topicId: topic.topicId, testId: included.testId },
      }),
    ).resolves.toBe(0);
    await expect(
      prisma.learningTest.findUniqueOrThrow({ where: { id: included.testId } }),
    ).resolves.toMatchObject({ topicId: null, deletedAt: expect.any(Date) });
  });

  it('should_deny_removal_when_the_topic_is_restricted', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TOPIC', topicId: topic.topicId, reason: 'Test restriction' },
    });
    await prisma.learningTopicRestriction.create({
      data: { caseId: moderationCase.id, topicId: topic.topicId },
    });

    await expect(
      exerciseRemoval.removeFromOwnedTopic({
        actorUserId: ownerUserId,
        topicId: topic.topicId,
        testId: included.testId,
        expectedRevision: included.topicRevision,
        choice: LEARNING_TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE,
        operationId: randomUUID(),
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      prisma.learningTopicDraftExercise.count({
        where: { topicId: topic.topicId, testId: included.testId },
      }),
    ).resolves.toBe(1);
  });

  it('should_allow_metadata_only_removal_of_a_restricted_exercise_without_lifting_its_block', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);
    const test = await prisma.learningTest.findUniqueOrThrow({
      where: { id: included.testId },
      select: { lineageId: true },
    });
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TEST', rootLineageId: test.lineageId, reason: 'Test restriction' },
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: moderationCase.id, lineageId: test.lineageId },
    });

    await expect(
      exerciseRemoval.removeFromOwnedTopic({
        actorUserId: ownerUserId,
        topicId: topic.topicId,
        testId: included.testId,
        expectedRevision: included.topicRevision,
        choice: LEARNING_TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE,
        operationId: randomUUID(),
      }),
    ).resolves.toMatchObject({ result: LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.KEPT_PRIVATE });
    await expect(
      prisma.learningTopicDraftExercise.count({
        where: { topicId: topic.topicId, testId: included.testId },
      }),
    ).resolves.toBe(0);
    await expect(
      prisma.learningTestRestriction.count({ where: { caseId: moderationCase.id } }),
    ).resolves.toBe(1);
    await expect(
      prisma.learningTest.findUniqueOrThrow({ where: { id: included.testId } }),
    ).resolves.toMatchObject({
      topicId: null,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      deletedAt: null,
    });
  });

  it('should_soft_delete_a_restricted_exercise_without_removing_moderation_evidence', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);
    const test = await prisma.learningTest.findUniqueOrThrow({
      where: { id: included.testId },
      select: { lineageId: true },
    });
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TEST', rootLineageId: test.lineageId, reason: 'Test restriction' },
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: moderationCase.id, lineageId: test.lineageId },
    });

    await expect(
      exerciseRemoval.removeFromOwnedTopic({
        actorUserId: ownerUserId,
        topicId: topic.topicId,
        testId: included.testId,
        expectedRevision: included.topicRevision,
        choice: LEARNING_TOPIC_EXERCISE_REMOVAL.DELETE,
        operationId: randomUUID(),
      }),
    ).resolves.toMatchObject({ result: LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.DELETED });
    await expect(
      prisma.learningTest.findUniqueOrThrow({ where: { id: included.testId } }),
    ).resolves.toMatchObject({ topicId: null, deletedAt: expect.any(Date) });
    await expect(
      prisma.learningTestRestriction.findMany({
        where: { caseId: moderationCase.id },
        select: { lineageId: true, liftedAt: true },
      }),
    ).resolves.toEqual([{ lineageId: test.lineageId, liftedAt: null }]);
    await expect(
      prisma.learningModerationCase.findUnique({ where: { id: moderationCase.id } }),
    ).resolves.not.toBeNull();
  });

  it('should_reject_reusing_a_removal_operation_id_with_a_different_payload', async () => {
    const topic = await createDraftTopic();
    const included = await createIncludedExercise(topic.topicId);
    const operationId = randomUUID();
    const input = {
      actorUserId: ownerUserId,
      topicId: topic.topicId,
      testId: included.testId,
      expectedRevision: included.topicRevision,
      choice: LEARNING_TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE,
      operationId,
    };
    const result = await exerciseRemoval.removeFromOwnedTopic(input);

    await expect(
      exerciseRemoval.removeFromOwnedTopic({
        ...input,
        choice: LEARNING_TOPIC_EXERCISE_REMOVAL.DELETE,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId: topic.topicId } }),
    ).resolves.toMatchObject({ revision: result.revision });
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
        operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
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
