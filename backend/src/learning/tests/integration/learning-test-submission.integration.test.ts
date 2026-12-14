import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import {
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '../../../common/exceptions/domain.exception';
import { PrismaLearningTestDraftRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-draft.repository';
import { PrismaLearningTestPublicationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-publication.repository';
import { PrismaLearningTestOpeningRepository } from '../../infrastructure/persistence/player/prisma-learning-test-opening.repository';
import { PrismaLearningTestSubmissionRepository } from '../../infrastructure/persistence/player/prisma-learning-test-submission.repository';
import { PrismaLearningTestResultReader } from '../../infrastructure/persistence/player/prisma-learning-test-result.reader';
import { GetLearningTestResultUseCase } from '../../application/use-cases/player/get-learning-test-result.use-case';
import type { LearningTestResult } from '../../application/projections/player/to-learning-test-result';
import {
  createAuthoringClaims,
  createTestTicketService,
} from '../fixtures/learning-operation-tickets';
import { OpenLearningTestUseCase } from '../../application/use-cases/player/open-learning-test.use-case';
import { IssueLearningTestSubmissionTicketUseCase } from '../../application/use-cases/player/issue-learning-test-submission-ticket.use-case';
import { SubmitLearningTestUseCase } from '../../application/use-cases/player/submit-learning-test.use-case';
import { QUESTION_TYPE } from '../../domain/enums/question-type';
import { MS_PER_HOUR } from '../../domain/time-units';
import { LEARNING_OPENING_LIFETIME_MS } from '../../domain/policies/learning-test-opening.policy';
import type { LearningTestDraftContent } from '../../domain/tests/learning-test-content.types';

const GUEST_RESULT_LIFETIME_MS = 24 * MS_PER_HOUR;

function expiredWindow(lifetimeMs: number): { readonly startedAt: Date; readonly expiresAt: Date } {
  const expiresAt = Date.now() - MS_PER_HOUR;
  return { startedAt: new Date(expiresAt - lifetimeMs), expiresAt: new Date(expiresAt) };
}

const databaseUrl = requireLearningTestDatabaseUrl('Submission');

const doc = (text: string) =>
  ({
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  }) as const;
const content = {
  schemaVersion: 1,
  title: 'Submission test',
  description: '',
  groups: [
    {
      groupId: 'group-1',
      title: 'First group',
      instruction: doc('Choose'),
      material: doc('Read'),
      questions: [
        {
          questionId: 'question-1',
          kind: QUESTION_TYPE.SINGLE_CHOICE,
          prompt: doc('Answer?'),
          options: [
            { optionId: 'a', label: doc('Correct') },
            { optionId: 'b', label: doc('Wrong') },
          ],
          solution: { correctOptionId: 'a' },
          explanation: doc('Because A'),
        },
      ],
    },
  ],
} as const;
const textContent = {
  schemaVersion: 1,
  title: 'Text submission test',
  description: '',
  groups: [
    {
      groupId: 'group-1',
      title: 'First group',
      instruction: doc('Answer'),
      material: doc('Read'),
      questions: [
        {
          questionId: 'question-text',
          kind: QUESTION_TYPE.TEXT,
          prompt: doc('Write the negative form of do.'),
          configuration: {},
          solution: { acceptedAnswers: ["don't", 'do not'] },
          explanation: doc('Both alternatives are accepted.'),
        },
      ],
    },
  ],
} satisfies LearningTestDraftContent;
const multipleChoiceContent = {
  schemaVersion: 1,
  title: 'Multiple choice submission test',
  description: '',
  groups: [
    {
      groupId: 'group-1',
      title: 'First group',
      instruction: doc('Select all that apply'),
      material: doc('Read'),
      questions: [
        {
          questionId: 'question-multiple',
          kind: QUESTION_TYPE.MULTIPLE_CHOICE,
          prompt: doc('Select the future forms.'),
          configuration: {
            options: [
              { optionId: 'option-a', label: doc('will go') },
              { optionId: 'option-b', label: doc('went') },
              { optionId: 'option-c', label: doc('is going to go') },
            ],
          },
          solution: { correctOptionIds: ['option-a', 'option-c'] },
          explanation: doc('Both forms refer to the future.'),
        },
      ],
    },
  ],
} satisfies LearningTestDraftContent;
const matchingContent = {
  schemaVersion: 1,
  title: 'Matching submission test',
  description: '',
  groups: [
    {
      groupId: 'group-1',
      title: 'First group',
      instruction: doc('Match the pairs'),
      material: doc(''),
      questions: [
        {
          questionId: 'question-matching',
          kind: QUESTION_TYPE.MATCHING,
          prompt: doc(''),
          configuration: {
            left: [
              { elementId: 'left-a', label: doc('cat') },
              { elementId: 'left-b', label: doc('dog') },
              { elementId: 'left-c', label: doc('bird') },
              { elementId: 'left-d', label: doc('fish') },
            ],
            right: [
              { elementId: 'right-a', label: doc('кіт') },
              { elementId: 'right-b', label: doc('собака') },
              { elementId: 'right-c', label: doc('птах') },
              { elementId: 'right-d', label: doc('риба') },
            ],
          },
          solution: {
            pairs: [
              { leftId: 'left-a', rightId: 'right-a' },
              { leftId: 'left-b', rightId: 'right-b' },
              { leftId: 'left-c', rightId: 'right-c' },
              { leftId: 'left-d', rightId: 'right-d' },
            ],
          },
          explanation: doc('Each animal is matched to its translation.'),
        },
      ],
    },
  ],
} satisfies LearningTestDraftContent;
const answers = [
  { questionId: 'question-1', kind: QUESTION_TYPE.SINGLE_CHOICE, selectedOptionId: 'a' },
] as const;

describe('Learning test submission PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  const tickets = createTestTicketService();
  let opener: OpenLearningTestUseCase;
  let submitter: SubmitLearningTestUseCase;
  let resultReader: GetLearningTestResultUseCase;
  const issuer = new IssueLearningTestSubmissionTicketUseCase(tickets);
  let ownerId: string;
  let testId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    opener = new OpenLearningTestUseCase(
      tickets,
      new PrismaLearningTestOpeningRepository(prisma, tickets),
    );
    submitter = new SubmitLearningTestUseCase(
      tickets,
      new PrismaLearningTestSubmissionRepository(prisma, tickets),
    );
    resultReader = new GetLearningTestResultUseCase(
      new PrismaLearningTestResultReader(prisma, tickets),
    );
  }, 60_000);

  afterAll(async () => database?.close());

  beforeEach(async () => {
    ownerId = randomUUID();
    testId = randomUUID();
    const lineageId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
    await prisma.learningLineage.create({ data: { id: lineageId, rootId: lineageId } });
    await prisma.learningTest.create({
      data: { id: testId, ownerUserId: ownerId, lineageId, visibility: 'PUBLIC' },
    });
    await prisma.learningTestDraft.create({ data: { testId } });
    const saved = await new PrismaLearningTestDraftRepository(prisma).saveOwnedDraft({
      testId,
      actorUserId: ownerId,
      expectedRevision: 0,
      content,
    });
    await new PrismaLearningTestPublicationRepository(prisma).publishOwnedTest({
      testId,
      actorUserId: ownerId,
      expectedRevision: saved.revision,
      claims: createAuthoringClaims(
        { operationName: 'PUBLISH_TEST', testId, revision: saved.revision },
        ownerId,
      ),
    });
  });

  async function openGuest() {
    return opener.execute({
      testId,
      ticket: tickets.issueOpeningTicket(testId).ticket,
      excludeFromViewCount: false,
    });
  }

  async function expectStoredSuccessfulResult(
    result: LearningTestResult,
    openingId: string,
    expectedQuestion: Readonly<Record<string, unknown>>,
  ) {
    expect(result.score).toEqual({ earnedPoints: 1, maxPoints: 1, percentage: 100 });
    expect(result.questions[0]).toMatchObject(expectedQuestion);
    expect(result.content.groups[0]?.questions[0]).not.toHaveProperty('solution');
    expect(result.content.groups[0]?.questions[0]).not.toHaveProperty('explanation');
    expect(await prisma.learningAttempt.count({ where: { openingId } })).toBe(1);
  }

  it('should_create_one_completed_attempt_and_replay_the_same_result', async () => {
    const opened = await openGuest();
    const ticket = issuer.execute({ openingId: opened.openingId, answers }).ticket;
    const input = {
      openingId: opened.openingId,
      openingCapability: opened.openingCapability ?? undefined,
      answers,
      ticket,
    };

    const first = await submitter.execute(input);
    const second = await submitter.execute(input);

    expect(second).toEqual(first);
    expect(first.score).toEqual({ earnedPoints: 1, maxPoints: 1, percentage: 100 });
    expect(first.resultCapability).toBeTruthy();
    expect(first.expiresAt.getTime() - first.submittedAt.getTime()).toBe(24 * 60 * 60 * 1000);
    expect(await prisma.learningAttempt.count({ where: { openingId: opened.openingId } })).toBe(1);
    expect(await prisma.learningReceipt.count({ where: { operationName: 'SUBMIT_TEST' } })).toBe(1);
  });

  it('should_save_publish_submit_and_read_a_text_answer_without_leaking_the_solution_to_the_player', async () => {
    const draft = await new PrismaLearningTestDraftRepository(prisma).saveOwnedDraft({
      testId,
      actorUserId: ownerId,
      expectedRevision: 1,
      content: textContent,
    });
    await new PrismaLearningTestPublicationRepository(prisma).publishOwnedTest({
      testId,
      actorUserId: ownerId,
      expectedRevision: draft.revision,
      claims: createAuthoringClaims(
        { operationName: 'PUBLISH_TEST', testId, revision: draft.revision },
        ownerId,
      ),
    });

    const opened = await openGuest();
    expect(opened.content.groups[0]?.questions[0]).toEqual({
      questionId: 'question-text',
      kind: QUESTION_TYPE.TEXT,
      prompt: doc('Write the negative form of do.'),
    });
    const textAnswers = [
      {
        questionId: 'question-text',
        kind: QUESTION_TYPE.TEXT,
        text: '  DO NOT  ',
      },
    ] as const;
    const ticket = issuer.execute({ openingId: opened.openingId, answers: textAnswers }).ticket;
    const submitted = await submitter.execute({
      openingId: opened.openingId,
      openingCapability: opened.openingCapability ?? undefined,
      answers: textAnswers,
      ticket,
    });
    const result = await resultReader.execute({
      attemptId: submitted.attemptId,
      resultCapability: submitted.resultCapability ?? undefined,
    });

    await expectStoredSuccessfulResult(result, opened.openingId, {
      kind: QUESTION_TYPE.TEXT,
      text: '  DO NOT  ',
      acceptedAnswers: ["don't", 'do not'],
      isCorrect: true,
    });
  });

  it('should_save_publish_submit_and_read_a_multiple_choice_result', async () => {
    const draft = await new PrismaLearningTestDraftRepository(prisma).saveOwnedDraft({
      testId,
      actorUserId: ownerId,
      expectedRevision: 1,
      content: multipleChoiceContent,
    });
    await new PrismaLearningTestPublicationRepository(prisma).publishOwnedTest({
      testId,
      actorUserId: ownerId,
      expectedRevision: draft.revision,
      claims: createAuthoringClaims(
        { operationName: 'PUBLISH_TEST', testId, revision: draft.revision },
        ownerId,
      ),
    });

    const opened = await openGuest();
    expect(opened.content.groups[0]?.questions[0]).toEqual({
      questionId: 'question-multiple',
      kind: QUESTION_TYPE.MULTIPLE_CHOICE,
      prompt: doc('Select the future forms.'),
      options: [
        { optionId: 'option-a', label: doc('will go') },
        { optionId: 'option-b', label: doc('went') },
        { optionId: 'option-c', label: doc('is going to go') },
      ],
    });

    const multipleChoiceAnswers = [
      {
        questionId: 'question-multiple',
        kind: QUESTION_TYPE.MULTIPLE_CHOICE,
        selectedOptionIds: ['option-c', 'option-a'],
      },
    ] as const;
    const ticket = issuer.execute({
      openingId: opened.openingId,
      answers: multipleChoiceAnswers,
    }).ticket;
    const submitted = await submitter.execute({
      openingId: opened.openingId,
      openingCapability: opened.openingCapability ?? undefined,
      answers: multipleChoiceAnswers,
      ticket,
    });
    const result = await resultReader.execute({
      attemptId: submitted.attemptId,
      resultCapability: submitted.resultCapability ?? undefined,
    });

    await expectStoredSuccessfulResult(result, opened.openingId, {
      kind: QUESTION_TYPE.MULTIPLE_CHOICE,
      selectedOptionIds: ['option-c', 'option-a'],
      correctOptionIds: ['option-a', 'option-c'],
      isCorrect: true,
      earnedPoints: 1,
    });
  });

  it('should_keep_matching_right_order_across_open_retries_submission_and_result_reads', async () => {
    const draft = await new PrismaLearningTestDraftRepository(prisma).saveOwnedDraft({
      testId,
      actorUserId: ownerId,
      expectedRevision: 1,
      content: matchingContent,
    });
    await new PrismaLearningTestPublicationRepository(prisma).publishOwnedTest({
      testId,
      actorUserId: ownerId,
      expectedRevision: draft.revision,
      claims: createAuthoringClaims(
        { operationName: 'PUBLISH_TEST', testId, revision: draft.revision },
        ownerId,
      ),
    });

    const openingInput = {
      testId,
      ticket: tickets.issueOpeningTicket(testId).ticket,
      excludeFromViewCount: false,
    };
    const opened = await opener.execute(openingInput);
    const retried = await opener.execute(openingInput);
    expect(retried).toEqual(opened);

    const playerQuestion = opened.content.groups[0]?.questions[0];
    if (playerQuestion?.kind !== QUESTION_TYPE.MATCHING) {
      throw new Error('Expected a matching question in the opened test.');
    }
    const presentedRightIds = playerQuestion.configuration.right.map(({ elementId }) => elementId);
    expect([...presentedRightIds].sort()).toEqual(['right-a', 'right-b', 'right-c', 'right-d']);

    const matchingAnswers = [
      {
        questionId: 'question-matching',
        kind: QUESTION_TYPE.MATCHING,
        pairs: [
          { leftId: 'left-a', rightId: 'right-a' },
          { leftId: 'left-b', rightId: 'right-d' },
        ],
      },
    ] as const;
    const ticket = issuer.execute({ openingId: opened.openingId, answers: matchingAnswers }).ticket;
    const submitted = await submitter.execute({
      openingId: opened.openingId,
      openingCapability: opened.openingCapability ?? undefined,
      answers: matchingAnswers,
      ticket,
    });
    const result = await resultReader.execute({
      attemptId: submitted.attemptId,
      resultCapability: submitted.resultCapability ?? undefined,
    });

    const resultQuestion = result.content.groups[0]?.questions[0];
    if (resultQuestion?.kind !== QUESTION_TYPE.MATCHING) {
      throw new Error('Expected a matching question in the result.');
    }
    expect(resultQuestion.configuration.right.map(({ elementId }) => elementId)).toEqual(
      presentedRightIds,
    );
    expect(result.score).toEqual({ earnedPoints: 1, maxPoints: 4, percentage: 25 });
    expect(result.questions[0]).toMatchObject({
      kind: QUESTION_TYPE.MATCHING,
      pairs: [
        {
          leftId: 'left-a',
          selectedRightId: 'right-a',
          correctRightId: 'right-a',
          isCorrect: true,
        },
        {
          leftId: 'left-b',
          selectedRightId: 'right-d',
          correctRightId: 'right-b',
          isCorrect: false,
        },
        { leftId: 'left-c', selectedRightId: null, correctRightId: 'right-c', isCorrect: false },
        { leftId: 'left-d', selectedRightId: null, correctRightId: 'right-d', isCorrect: false },
      ],
      explanation: doc('Each animal is matched to its translation.'),
    });
    expect(await prisma.learningAttempt.count({ where: { openingId: opened.openingId } })).toBe(1);
  });

  it('should_reject_a_new_submit_operation_for_an_already_completed_opening', async () => {
    const opened = await openGuest();
    const firstTicket = issuer.execute({ openingId: opened.openingId, answers }).ticket;
    await submitter.execute({
      openingId: opened.openingId,
      openingCapability: opened.openingCapability ?? undefined,
      answers,
      ticket: firstTicket,
    });
    const nextTicket = issuer.execute({ openingId: opened.openingId, answers }).ticket;

    await expect(
      submitter.execute({
        openingId: opened.openingId,
        openingCapability: opened.openingCapability ?? undefined,
        answers,
        ticket: nextTicket,
      }),
    ).rejects.toThrow(ConflictException);
    expect(await prisma.learningAttempt.count({ where: { openingId: opened.openingId } })).toBe(1);
  });

  it('should_recheck_visibility_and_preserve_no_attempt_on_denial', async () => {
    const opened = await openGuest();
    await prisma.learningTest.update({ where: { id: testId }, data: { visibility: 'PRIVATE' } });
    const ticket = issuer.execute({ openingId: opened.openingId, answers }).ticket;

    await expect(
      submitter.execute({
        openingId: opened.openingId,
        openingCapability: opened.openingCapability ?? undefined,
        answers,
        ticket,
      }),
    ).rejects.toThrow(NotFoundException);
    expect(await prisma.learningAttempt.count({ where: { openingId: opened.openingId } })).toBe(0);
  });

  it('should_reject_wrong_guest_capability', async () => {
    const opened = await openGuest();
    const ticket = issuer.execute({ openingId: opened.openingId, answers }).ticket;
    await expect(
      submitter.execute({
        openingId: opened.openingId,
        openingCapability: 'incorrect',
        answers,
        ticket,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('should_read_a_guest_result_only_with_the_page_capability', async () => {
    const opened = await openGuest();
    const ticket = issuer.execute({ openingId: opened.openingId, answers }).ticket;
    const submitted = await submitter.execute({
      openingId: opened.openingId,
      openingCapability: opened.openingCapability ?? undefined,
      answers,
      ticket,
    });

    const result = await resultReader.execute({
      attemptId: submitted.attemptId,
      resultCapability: submitted.resultCapability ?? undefined,
    });

    expect(result.score).toEqual(submitted.score);
    expect(result.questions[0]?.explanation).toEqual(doc('Because A'));
    await expect(
      resultReader.execute({ attemptId: submitted.attemptId, resultCapability: 'wrong' }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      resultReader.execute({ attemptId: randomUUID(), resultCapability: 'wrong' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('should_deny_a_result_after_visibility_is_revoked', async () => {
    const opened = await openGuest();
    const ticket = issuer.execute({ openingId: opened.openingId, answers }).ticket;
    const submitted = await submitter.execute({
      openingId: opened.openingId,
      openingCapability: opened.openingCapability ?? undefined,
      answers,
      ticket,
    });
    await prisma.learningTest.update({ where: { id: testId }, data: { visibility: 'PRIVATE' } });

    await expect(
      resultReader.execute({
        attemptId: submitted.attemptId,
        resultCapability: submitted.resultCapability ?? undefined,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('should_return_the_latest_authenticated_result_within_retention', async () => {
    const learnerId = randomUUID();
    await prisma.user.create({ data: { id: learnerId, email: `${learnerId}@example.test` } });
    const opened = await opener.execute({
      testId,
      ticket: tickets.issueOpeningTicket(testId, learnerId).ticket,
      actorUserId: learnerId,
      excludeFromViewCount: false,
    });
    const ticket = issuer.execute({
      openingId: opened.openingId,
      actorUserId: learnerId,
      answers,
    }).ticket;
    const submitted = await submitter.execute({
      openingId: opened.openingId,
      actorUserId: learnerId,
      answers,
      ticket,
    });

    const direct = await resultReader.execute({
      attemptId: submitted.attemptId,
      actorUserId: learnerId,
    });
    const latest = await resultReader.latest({ testId, actorUserId: learnerId });

    expect(direct).toEqual(submitted);
    expect(latest?.attemptId).toBe(submitted.attemptId);
    expect(submitted.expiresAt.getTime() - submitted.submittedAt.getTime()).toBe(
      3 * 24 * 60 * 60 * 1000,
    );
    await expect(
      resultReader.execute({ attemptId: submitted.attemptId, actorUserId: randomUUID() }),
    ).rejects.toThrow(NotFoundException);
  });

  it('should_conflict_when_a_ticket_is_reused_with_changed_answers', async () => {
    const opened = await openGuest();
    const ticket = issuer.execute({ openingId: opened.openingId, answers }).ticket;
    const input = {
      openingId: opened.openingId,
      openingCapability: opened.openingCapability ?? undefined,
      ticket,
    };
    await submitter.execute({ ...input, answers });

    await expect(
      submitter.execute({ ...input, answers: [{ ...answers[0], selectedOptionId: 'b' }] }),
    ).rejects.toThrow(ConflictException);
    expect(await prisma.learningAttempt.count({ where: { openingId: opened.openingId } })).toBe(1);
  });

  it('should_deduplicate_concurrent_submits_of_the_same_ticket', async () => {
    const opened = await openGuest();
    const ticket = issuer.execute({ openingId: opened.openingId, answers }).ticket;
    const input = {
      openingId: opened.openingId,
      openingCapability: opened.openingCapability ?? undefined,
      ticket,
      answers,
    };

    const [first, second] = await Promise.all([submitter.execute(input), submitter.execute(input)]);

    expect(second).toEqual(first);
    expect(await prisma.learningAttempt.count({ where: { openingId: opened.openingId } })).toBe(1);
  });

  it('should_reject_submission_after_opening_expiry_without_creating_an_attempt', async () => {
    const opened = await openGuest();
    const expired = expiredWindow(LEARNING_OPENING_LIFETIME_MS);
    await prisma.learningOpening.update({
      where: { id: opened.openingId },
      data: {
        createdAt: expired.startedAt,
        expiresAt: expired.expiresAt,
      },
    });
    const ticket = issuer.execute({ openingId: opened.openingId, answers }).ticket;

    await expect(
      submitter.execute({
        openingId: opened.openingId,
        openingCapability: opened.openingCapability ?? undefined,
        answers,
        ticket,
      }),
    ).rejects.toThrow(UnauthorizedException);
    expect(await prisma.learningAttempt.count({ where: { openingId: opened.openingId } })).toBe(0);
  });

  it('should_expire_an_authorized_result_without_extending_its_retention', async () => {
    const opened = await openGuest();
    const ticket = issuer.execute({ openingId: opened.openingId, answers }).ticket;
    const input = {
      openingId: opened.openingId,
      openingCapability: opened.openingCapability ?? undefined,
      answers,
      ticket,
    };
    const submitted = await submitter.execute(input);
    const expired = expiredWindow(GUEST_RESULT_LIFETIME_MS);
    await prisma.learningAttempt.update({
      where: { id: submitted.attemptId },
      data: {
        submittedAt: expired.startedAt,
        expiresAt: expired.expiresAt,
      },
    });

    await expect(
      resultReader.execute({
        attemptId: submitted.attemptId,
        resultCapability: submitted.resultCapability ?? undefined,
      }),
    ).rejects.toThrow(UnauthorizedException);
    await expect(submitter.execute(input)).rejects.toThrow(UnauthorizedException);
  });
});
