import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { PrismaLearningTopicCreationRepository } from '../../infrastructure/persistence/prisma-learning-topic-creation.repository';
import { PrismaLearningTopicDraftRepository } from '../../infrastructure/persistence/prisma-learning-topic-draft.repository';
import { PrismaLearningTopicPublicationRepository } from '../../infrastructure/persistence/prisma-learning-topic-publication.repository';
import { PrismaLearningTopicVisibilityRepository } from '../../infrastructure/persistence/prisma-learning-topic-visibility.repository';
import { PrismaLearningTopicOpeningRepository } from '../../infrastructure/persistence/prisma-learning-topic-opening.repository';
import { PrismaLearningTestCreationRepository } from '../../infrastructure/persistence/prisma-learning-test-creation.repository';
import { PrismaLearningTestDraftRepository } from '../../infrastructure/persistence/prisma-learning-test-draft.repository';
import { PrismaLearningTopicExerciseCopyRepository } from '../../infrastructure/persistence/prisma-learning-topic-exercise-copy.repository';
import { PrismaLearningTopicExerciseRemovalRepository } from '../../infrastructure/persistence/prisma-learning-topic-exercise-removal.repository';
import { PrismaLearningTestOpeningRepository } from '../../infrastructure/persistence/prisma-learning-test-opening.repository';
import { LearningOperationTicketService } from '../../infrastructure/security/learning-operation-ticket.service';
import { IssueLearningTopicOpeningTicketUseCase } from '../../application/use-cases/issue-learning-topic-opening-ticket.use-case';
import { IssueLearningTopicExerciseOpeningTicketUseCase } from '../../application/use-cases/issue-learning-topic-exercise-opening-ticket.use-case';
import { OpenLearningTopicUseCase } from '../../application/use-cases/open-learning-topic.use-case';
import { OpenLearningTestUseCase } from '../../application/use-cases/open-learning-test.use-case';
import { PrismaLearningTestSubmissionRepository } from '../../infrastructure/persistence/prisma-learning-test-submission.repository';
import { PrismaLearningTestResultReader } from '../../infrastructure/persistence/prisma-learning-test-result.reader';
import { IssueLearningTestSubmissionTicketUseCase } from '../../application/use-cases/issue-learning-test-submission-ticket.use-case';
import { SubmitLearningTestUseCase } from '../../application/use-cases/submit-learning-test.use-case';
import { GetLearningTestResultUseCase } from '../../application/use-cases/get-learning-test-result.use-case';
import { singleChoiceTestDraft } from '../fixtures/single-choice-test-draft';
import { QUESTION_TYPE } from '../../domain/enums/question-type';
import { NotFoundException } from '../../../common/exceptions/domain.exception';
import { createAuthoringClaims } from '../fixtures/learning-operation-tickets';

const databaseUrl = requireLearningTestDatabaseUrl('Topic opening');

const topicContent = {
  schemaVersion: 1,
  title: 'Future forms',
  description: 'Learn and practise future forms.',
  englishLevel: 'B1',
  materials: {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'heading', level: 2, content: [{ type: 'text', text: 'Predictions' }] }],
  },
} as const;

describe('Learning topic opening PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let ownerId: string;
  let topicId: string;
  let exerciseTestId: string;
  let exerciseDraftRevision: number;
  let tickets: LearningOperationTicketService;
  let issueOpeningTicket: IssueLearningTopicOpeningTicketUseCase;
  let openTopic: OpenLearningTopicUseCase;
  let visibility: PrismaLearningTopicVisibilityRepository;
  let issueExerciseOpeningTicket: IssueLearningTopicExerciseOpeningTicketUseCase;
  let openExercise: OpenLearningTestUseCase;
  let submitExercise: SubmitLearningTestUseCase;
  let readExerciseResult: GetLearningTestResultUseCase;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    tickets = new LearningOperationTicketService(
      new ConfigService({
        learning: {
          operationSigningKeys: JSON.stringify({ v1: Buffer.alloc(32, 42).toString('base64') }),
          operationActiveKeyVersion: 'v1',
        },
      }),
    );
    const openingRepository = new PrismaLearningTopicOpeningRepository(prisma);
    issueOpeningTicket = new IssueLearningTopicOpeningTicketUseCase(tickets);
    openTopic = new OpenLearningTopicUseCase(tickets, openingRepository);
    issueExerciseOpeningTicket = new IssueLearningTopicExerciseOpeningTicketUseCase(tickets);
    const testOpeningRepository = new PrismaLearningTestOpeningRepository(prisma, tickets);
    openExercise = new OpenLearningTestUseCase(tickets, testOpeningRepository);
    const submissionRepository = new PrismaLearningTestSubmissionRepository(prisma, tickets);
    submitExercise = new SubmitLearningTestUseCase(tickets, submissionRepository);
    readExerciseResult = new GetLearningTestResultUseCase(
      new PrismaLearningTestResultReader(prisma, tickets),
    );
    visibility = new PrismaLearningTopicVisibilityRepository(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });

    const created = await new PrismaLearningTopicCreationRepository(prisma).createOwnedTopic({
      actorUserId: ownerId,
    });
    topicId = created.topicId;
    const saved = await new PrismaLearningTopicDraftRepository(prisma).saveOwnedDraft({
      topicId,
      actorUserId: ownerId,
      expectedRevision: created.revision,
      content: topicContent,
    });
    const source = await new PrismaLearningTestCreationRepository(prisma).createOwnedTest({
      actorUserId: ownerId,
    });
    const savedTest = await new PrismaLearningTestDraftRepository(prisma).saveOwnedDraft({
      testId: source.testId,
      actorUserId: ownerId,
      expectedRevision: source.revision,
      content: singleChoiceTestDraft({
        title: 'Exercise 1',
        description: 'Choose a future form.',
        groupTitle: 'Predictions',
        instruction: 'Choose the correct option.',
        material: '',
        prompt: 'I think she ___ win.',
        correctAnswer: 'will',
        incorrectAnswer: 'was',
        explanation: 'Use will for a prediction.',
      }),
    });
    const copied = await new PrismaLearningTopicExerciseCopyRepository(prisma).copyIntoOwnedTopic({
      actorUserId: ownerId,
      topicId,
      sourceTestId: source.testId,
      sourceSnapshot: 'DRAFT',
      expectedSourceRevision: savedTest.revision,
      expectedTopicRevision: saved.revision,
      operationId: randomUUID(),
    });
    exerciseTestId = copied.testId;
    exerciseDraftRevision = copied.revision;
    await new PrismaLearningTopicPublicationRepository(prisma).publishOwnedTopic({
      topicId,
      actorUserId: ownerId,
      expectedRevision: copied.revision,
      claims: createAuthoringClaims(
        { operationName: 'PUBLISH_TOPIC', topicId, revision: copied.revision },
        ownerId,
      ),
    });
    await visibility.changeOwnedTopicVisibility({
      topicId,
      actorUserId: ownerId,
      visibility: 'PUBLIC',
      expectedAccessRevision: 0,
      claims: createAuthoringClaims(
        { operationName: 'CHANGE_TOPIC_VISIBILITY', topicId, revision: 0, visibility: 'PUBLIC' },
        ownerId,
      ),
    });
  });

  it('should_return_the_same_published_snapshot_and_count_only_once_on_ticket_retry', async () => {
    const { ticket } = issueOpeningTicket.execute({ topicId });

    const first = await openTopic.execute({ topicId, ticket, excludeFromViewCount: false });
    const retry = await openTopic.execute({ topicId, ticket, excludeFromViewCount: false });

    expect(retry).toEqual(first);
    expect(first).toMatchObject({
      topicId,
      versionNumber: 1,
      content: {
        schemaVersion: 1,
        title: 'Future forms',
        englishLevel: 'B1',
        materials: topicContent.materials,
        exercises: [
          {
            testId: exerciseTestId,
            position: 0,
            status: 'AVAILABLE',
            title: 'Exercise 1',
            description: 'Choose a future form.',
            englishLevel: null,
            versionNumber: 1,
          },
        ],
      },
    });
    await expect(
      prisma.learningTopic
        .findUniqueOrThrow({ where: { id: topicId } })
        .then((topic) => topic.pageOpenCount),
    ).resolves.toBe(1n);
  });

  it('should_not_count_owner_preview_or_prefetch', async () => {
    const ownerTicket = issueOpeningTicket.execute({ topicId, actorUserId: ownerId }).ticket;
    const prefetchTicket = issueOpeningTicket.execute({ topicId }).ticket;

    await openTopic.execute({
      topicId,
      ticket: ownerTicket,
      actorUserId: ownerId,
      excludeFromViewCount: false,
    });
    await openTopic.execute({ topicId, ticket: prefetchTicket, excludeFromViewCount: true });

    await expect(
      prisma.learningTopic
        .findUniqueOrThrow({ where: { id: topicId } })
        .then((topic) => topic.pageOpenCount),
    ).resolves.toBe(0n);
  });

  it('should_open_the_current_topic_exercise_version_and_count_its_views_once', async () => {
    const { ticket } = issueExerciseOpeningTicket.execute({ topicId, testId: exerciseTestId });

    const first = await openExercise.execute({
      topicId,
      testId: exerciseTestId,
      ticket,
      excludeFromViewCount: false,
    });
    const retry = await openExercise.execute({
      topicId,
      testId: exerciseTestId,
      ticket,
      excludeFromViewCount: false,
    });
    const topic = await prisma.learningTopic.findUniqueOrThrow({
      where: { id: topicId },
      select: { currentVersionId: true },
    });
    if (topic.currentVersionId === null) throw new Error('Topic must have a published version');
    const membership = await prisma.learningTopicVersionExercise.findUniqueOrThrow({
      where: {
        topicVersionId_testId: { topicVersionId: topic.currentVersionId, testId: exerciseTestId },
      },
      select: { testVersionId: true },
    });
    const opening = await prisma.learningOpening.findUniqueOrThrow({
      where: { id: first.openingId },
      select: { testVersionId: true },
    });

    expect(retry).toEqual(first);
    expect(opening.testVersionId).toBe(membership.testVersionId);
    expect(await prisma.learningOpening.count({ where: { testId: exerciseTestId } })).toBe(1);
    expect(
      await prisma.learningTest
        .findUniqueOrThrow({ where: { id: exerciseTestId } })
        .then((test) => test.pageOpenCount),
    ).toBe(1n);
  });

  it('should_deny_a_ticket_while_topic_is_restricted_and_replay_the_same_opening_after_lift', async () => {
    const { ticket } = issueExerciseOpeningTicket.execute({ topicId, testId: exerciseTestId });
    const opened = await openExercise.execute({
      topicId,
      testId: exerciseTestId,
      ticket,
      excludeFromViewCount: false,
    });
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TOPIC', topicId, reason: 'Topic exercise opening integration fixture' },
    });
    await prisma.learningTopicRestriction.create({
      data: { caseId: moderationCase.id, topicId },
    });

    await expect(
      openExercise.execute({
        topicId,
        testId: exerciseTestId,
        ticket,
        excludeFromViewCount: false,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await prisma.learningTopicRestriction.update({
      where: { caseId_topicId: { caseId: moderationCase.id, topicId } },
      data: { liftedAt: new Date(), liftReason: 'Restriction integration fixture lifted' },
    });
    const replayed = await openExercise.execute({
      topicId,
      testId: exerciseTestId,
      ticket,
      excludeFromViewCount: false,
    });

    expect(replayed).toEqual(opened);
    await expect(
      prisma.learningTest
        .findUniqueOrThrow({ where: { id: exerciseTestId } })
        .then((test) => test.pageOpenCount),
    ).resolves.toBe(1n);
  });

  it('should_deny_replaying_an_opening_after_the_exercise_is_removed_from_the_current_topic_publication', async () => {
    const { ticket } = issueExerciseOpeningTicket.execute({ topicId, testId: exerciseTestId });
    const opened = await openExercise.execute({
      topicId,
      testId: exerciseTestId,
      ticket,
      excludeFromViewCount: false,
    });
    const question = opened.content.groups[0]?.questions[0];
    if (question?.kind !== QUESTION_TYPE.SINGLE_CHOICE) {
      throw new Error('Expected a single-choice exercise question');
    }
    const selectedOptionId = question.options[0]?.optionId;
    if (selectedOptionId === undefined) throw new Error('Expected a player option');
    const answers = [
      { questionId: question.questionId, kind: QUESTION_TYPE.SINGLE_CHOICE, selectedOptionId },
    ];
    const submissionTicket = new IssueLearningTestSubmissionTicketUseCase(tickets).execute({
      openingId: opened.openingId,
      answers,
    }).ticket;
    const removed = await new PrismaLearningTopicExerciseRemovalRepository(
      prisma,
    ).removeFromOwnedTopic({
      actorUserId: ownerId,
      topicId,
      testId: exerciseTestId,
      expectedRevision: exerciseDraftRevision,
      choice: 'KEEP_PRIVATE',
      operationId: randomUUID(),
    });
    expect(removed.result).toBe('REMOVED_FROM_DRAFT');
    await expect(
      openExercise.execute({
        topicId,
        testId: exerciseTestId,
        ticket,
        excludeFromViewCount: false,
      }),
    ).resolves.toEqual(opened);
    await new PrismaLearningTopicPublicationRepository(prisma).publishOwnedTopic({
      topicId,
      actorUserId: ownerId,
      expectedRevision: removed.revision,
      claims: createAuthoringClaims(
        { operationName: 'PUBLISH_TOPIC', topicId, revision: removed.revision },
        ownerId,
      ),
    });

    await expect(
      openExercise.execute({
        topicId,
        testId: exerciseTestId,
        ticket,
        excludeFromViewCount: false,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      prisma.learningOpening.findUniqueOrThrow({ where: { id: opened.openingId } }),
    ).resolves.toBeDefined();
    await expect(
      submitExercise.execute({
        openingId: opened.openingId,
        openingCapability: opened.openingCapability ?? undefined,
        answers,
        ticket: submissionTicket,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(await prisma.learningAttempt.count({ where: { openingId: opened.openingId } })).toBe(0);
    await expect(
      prisma.learningTest
        .findUniqueOrThrow({ where: { id: exerciseTestId } })
        .then((test) => test.pageOpenCount),
    ).resolves.toBe(1n);
  });

  it('should_deny_submission_and_result_when_topic_access_is_revoked', async () => {
    const { ticket } = issueExerciseOpeningTicket.execute({ topicId, testId: exerciseTestId });
    const opened = await openExercise.execute({
      topicId,
      testId: exerciseTestId,
      ticket,
      excludeFromViewCount: false,
    });
    const question = opened.content.groups[0]?.questions[0];
    if (question?.kind !== QUESTION_TYPE.SINGLE_CHOICE) {
      throw new Error('Expected a single-choice exercise question');
    }
    const selectedOptionId = question.options[0]?.optionId;
    if (selectedOptionId === undefined) throw new Error('Expected a player option');
    const answers = [
      { questionId: question.questionId, kind: QUESTION_TYPE.SINGLE_CHOICE, selectedOptionId },
    ];
    const submitTicket = new IssueLearningTestSubmissionTicketUseCase(tickets).execute({
      openingId: opened.openingId,
      answers,
    }).ticket;

    const submitted = await submitExercise.execute({
      openingId: opened.openingId,
      openingCapability: opened.openingCapability ?? undefined,
      answers,
      ticket: submitTicket,
    });
    await visibility.changeOwnedTopicVisibility({
      topicId,
      actorUserId: ownerId,
      visibility: 'PRIVATE',
      expectedAccessRevision: 1,
      claims: createAuthoringClaims(
        { operationName: 'CHANGE_TOPIC_VISIBILITY', topicId, revision: 1, visibility: 'PRIVATE' },
        ownerId,
      ),
    });

    await expect(
      readExerciseResult.execute({
        attemptId: submitted.attemptId,
        resultCapability: submitted.resultCapability ?? undefined,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should_not_create_an_attempt_when_topic_access_is_revoked_before_submission', async () => {
    const { ticket } = issueExerciseOpeningTicket.execute({ topicId, testId: exerciseTestId });
    const opened = await openExercise.execute({
      topicId,
      testId: exerciseTestId,
      ticket,
      excludeFromViewCount: false,
    });
    const question = opened.content.groups[0]?.questions[0];
    if (question?.kind !== QUESTION_TYPE.SINGLE_CHOICE) {
      throw new Error('Expected a single-choice exercise question');
    }
    const selectedOptionId = question.options[0]?.optionId;
    if (selectedOptionId === undefined) throw new Error('Expected a player option');
    const answers = [
      { questionId: question.questionId, kind: QUESTION_TYPE.SINGLE_CHOICE, selectedOptionId },
    ];
    const submitTicket = new IssueLearningTestSubmissionTicketUseCase(tickets).execute({
      openingId: opened.openingId,
      answers,
    }).ticket;
    await visibility.changeOwnedTopicVisibility({
      topicId,
      actorUserId: ownerId,
      visibility: 'PRIVATE',
      expectedAccessRevision: 1,
      claims: createAuthoringClaims(
        { operationName: 'CHANGE_TOPIC_VISIBILITY', topicId, revision: 1, visibility: 'PRIVATE' },
        ownerId,
      ),
    });

    await expect(
      submitExercise.execute({
        openingId: opened.openingId,
        openingCapability: opened.openingCapability ?? undefined,
        answers,
        ticket: submitTicket,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(await prisma.learningAttempt.count({ where: { openingId: opened.openingId } })).toBe(0);
  });

  it('should_deny_a_guest_ticket_after_topic_visibility_is_revoked', async () => {
    const { ticket } = issueOpeningTicket.execute({ topicId });
    await openTopic.execute({ topicId, ticket, excludeFromViewCount: false });
    await visibility.changeOwnedTopicVisibility({
      topicId,
      actorUserId: ownerId,
      visibility: 'PRIVATE',
      expectedAccessRevision: 1,
      claims: createAuthoringClaims(
        { operationName: 'CHANGE_TOPIC_VISIBILITY', topicId, revision: 1, visibility: 'PRIVATE' },
        ownerId,
      ),
    });

    await expect(
      openTopic.execute({ topicId, ticket, excludeFromViewCount: false }),
    ).rejects.toThrow();
    await expect(
      prisma.learningTopic
        .findUniqueOrThrow({ where: { id: topicId } })
        .then((topic) => topic.pageOpenCount),
    ).resolves.toBe(1n);
  });
});
