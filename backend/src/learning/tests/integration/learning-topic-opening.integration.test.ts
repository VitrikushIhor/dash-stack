import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { PrismaLearningTopicCreationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-creation.repository';
import { PrismaLearningTopicDraftRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-draft.repository';
import { PrismaLearningTopicPublicationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-publication.repository';
import { PrismaLearningTopicVisibilityRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-visibility.repository';
import { PrismaLearningTopicOpeningRepository } from '../../infrastructure/persistence/player/prisma-learning-topic-opening.repository';
import { PrismaLearningTestCreationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-creation.repository';
import { PrismaLearningTestDraftRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-draft.repository';
import { PrismaLearningTopicExerciseCopyRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-exercise-copy.repository';
import { PrismaLearningTopicExerciseRemovalRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-exercise-removal.repository';
import { PrismaLearningTestOpeningRepository } from '../../infrastructure/persistence/player/prisma-learning-test-opening.repository';
import { PrismaLearningMediaRepository } from '../../infrastructure/persistence/media/prisma-learning-media.repository';
import { LearningOperationTicketService } from '../../infrastructure/security/learning-operation-ticket.service';
import { IssueLearningTopicOpeningTicketUseCase } from '../../application/use-cases/player/issue-learning-topic-opening-ticket.use-case';
import { IssueLearningTopicExerciseOpeningTicketUseCase } from '../../application/use-cases/player/issue-learning-topic-exercise-opening-ticket.use-case';
import { OpenLearningTopicUseCase } from '../../application/use-cases/player/open-learning-topic.use-case';
import { OpenLearningTestUseCase } from '../../application/use-cases/player/open-learning-test.use-case';
import { PrismaLearningTestSubmissionRepository } from '../../infrastructure/persistence/player/prisma-learning-test-submission.repository';
import { PrismaLearningTestResultReader } from '../../infrastructure/persistence/player/prisma-learning-test-result.reader';
import { IssueLearningTestSubmissionTicketUseCase } from '../../application/use-cases/player/issue-learning-test-submission-ticket.use-case';
import { SubmitLearningTestUseCase } from '../../application/use-cases/player/submit-learning-test.use-case';
import { GetLearningTestResultUseCase } from '../../application/use-cases/player/get-learning-test-result.use-case';
import { singleChoiceTestDraft } from '../fixtures/single-choice-test-draft';
import { QUESTION_TYPE } from '../../domain/enums/question-type';
import {
  NotFoundException,
  UnauthorizedException,
} from '../../../common/exceptions/domain.exception';
import { createAuthoringClaims } from '../fixtures/learning-operation-tickets';
import { createLearningPrincipalKey } from '../../infrastructure/security/learning-opening-identity';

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

const RECEIPT_LIFETIME_MS = 12 * 60 * 60 * 1_000;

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
  let mediaRepository: PrismaLearningMediaRepository;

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
    mediaRepository = new PrismaLearningMediaRepository(prisma);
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

  async function openExerciseWithSubmission() {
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

    return { ticket, opened, answers, submissionTicket };
  }

  async function expectExerciseOpenCount(expected: bigint): Promise<void> {
    const exercise = await prisma.learningTest.findUniqueOrThrow({
      where: { id: exerciseTestId },
      select: { pageOpenCount: true },
    });
    expect(exercise.pageOpenCount).toBe(expected);
  }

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
    await expectExerciseOpenCount(1n);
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
    await expectExerciseOpenCount(1n);
  });

  it('should_deny_replaying_an_opening_after_the_exercise_is_removed_from_the_current_topic_publication', async () => {
    const { ticket, opened, answers, submissionTicket } = await openExerciseWithSubmission();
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
    await expectExerciseOpenCount(1n);
  });

  it('should_deny_submission_and_result_when_topic_access_is_revoked', async () => {
    const { opened, answers, submissionTicket } = await openExerciseWithSubmission();

    const submitted = await submitExercise.execute({
      openingId: opened.openingId,
      openingCapability: opened.openingCapability ?? undefined,
      answers,
      ticket: submissionTicket,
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
    const { opened, answers, submissionTicket } = await openExerciseWithSubmission();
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
        ticket: submissionTicket,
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

  it('should_read_only_media_referenced_by_the_version_opened_with_the_ticket', async () => {
    const assetId = randomUUID();
    await prisma.learningAsset.create({
      data: {
        id: assetId,
        storageKey: `files/learning/${assetId}.png`,
        uploaderUserId: ownerId,
        mimeType: 'image/png',
        byteSize: 12n,
        width: 2,
        height: 2,
        state: 'READY',
        leaseExpiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    const unreferencedAssetId = randomUUID();
    await prisma.learningAsset.create({
      data: {
        id: unreferencedAssetId,
        storageKey: `files/learning/${unreferencedAssetId}.png`,
        uploaderUserId: ownerId,
        mimeType: 'image/png',
        byteSize: 12n,
        width: 2,
        height: 2,
        state: 'READY',
        leaseExpiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    const draft = await prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId } });
    await new PrismaLearningTopicDraftRepository(prisma).saveOwnedDraft({
      topicId,
      actorUserId: ownerId,
      expectedRevision: draft.revision,
      content: {
        ...topicContent,
        materials: {
          schemaVersion: 1,
          type: 'doc',
          content: [{ type: 'figure', assetId, caption: 'Protected topic image' }],
        },
      },
    });
    const latestDraft = await prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId } });
    await new PrismaLearningTopicPublicationRepository(prisma).publishOwnedTopic({
      topicId,
      actorUserId: ownerId,
      expectedRevision: latestDraft.revision,
      claims: createAuthoringClaims(
        { operationName: 'PUBLISH_TOPIC', topicId, revision: latestDraft.revision },
        ownerId,
      ),
    });

    const { ticket } = issueOpeningTicket.execute({ topicId });
    await openTopic.execute({ topicId, ticket, excludeFromViewCount: false });
    const claims = tickets.verifyTopicOpeningCapability(ticket, topicId);

    const currentDraft = await prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId } });
    const nextDraft = await new PrismaLearningTopicDraftRepository(prisma).saveOwnedDraft({
      topicId,
      actorUserId: ownerId,
      expectedRevision: currentDraft.revision,
      content: topicContent,
    });
    await new PrismaLearningTopicPublicationRepository(prisma).publishOwnedTopic({
      topicId,
      actorUserId: ownerId,
      expectedRevision: nextDraft.revision,
      claims: createAuthoringClaims(
        { operationName: 'PUBLISH_TOPIC', topicId, revision: nextDraft.revision },
        ownerId,
      ),
    });
    const nextTicket = issueOpeningTicket.execute({ topicId }).ticket;
    await openTopic.execute({ topicId, ticket: nextTicket, excludeFromViewCount: false });
    const nextClaims = tickets.verifyTopicOpeningCapability(nextTicket, topicId);

    await expect(
      mediaRepository.findReadableInOpenedTopic({ topicId, assetId, claims }),
    ).resolves.toMatchObject({ id: assetId, mimeType: 'image/png' });
    await expect(
      mediaRepository.findReadableInOpenedTopic({
        topicId,
        assetId: unreferencedAssetId,
        claims,
      }),
    ).resolves.toBeNull();
    await expect(
      mediaRepository.findReadableInOpenedTopic({ topicId, assetId, claims: nextClaims }),
    ).resolves.toBeNull();

    const unopenedTicket = issueOpeningTicket.execute({ topicId }).ticket;
    const unopenedClaims = tickets.verifyTopicOpeningCapability(unopenedTicket, topicId);
    await expect(
      mediaRepository.findReadableInOpenedTopic({ topicId, assetId, claims: unopenedClaims }),
    ).rejects.toThrow(UnauthorizedException);

    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TOPIC', topicId, reason: 'Learning media access integration fixture' },
    });
    await prisma.learningTopicRestriction.create({
      data: { caseId: moderationCase.id, topicId },
    });
    await expect(
      mediaRepository.findReadableInOpenedTopic({ topicId, assetId, claims }),
    ).resolves.toBeNull();
    await prisma.learningTopicRestriction.update({
      where: { caseId_topicId: { caseId: moderationCase.id, topicId } },
      data: { liftedAt: new Date() },
    });

    const receiptExpiredAt = Date.now() - 1;
    await prisma.learningReceipt.update({
      where: {
        principalKey_operationName_operationId: {
          principalKey: createLearningPrincipalKey(claims.principalKind, claims.principalId),
          operationName: claims.operationName,
          operationId: claims.nonce,
        },
      },
      data: {
        createdAt: new Date(receiptExpiredAt - RECEIPT_LIFETIME_MS),
        expiresAt: new Date(receiptExpiredAt),
      },
    });
    await expect(
      mediaRepository.findReadableInOpenedTopic({ topicId, assetId, claims }),
    ).rejects.toThrow(UnauthorizedException);

    await prisma.learningTopic.update({
      where: { id: topicId },
      data: { deletedAt: new Date() },
    });
    await expect(
      mediaRepository.findReadableInOpenedTopic({ topicId, assetId, claims: nextClaims }),
    ).resolves.toBeNull();
  });
});
