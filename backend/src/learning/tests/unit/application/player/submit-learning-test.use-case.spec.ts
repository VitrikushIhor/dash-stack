import { BadRequestException } from '@common/exceptions/domain.exception';
import { QUESTION_TYPE } from '../../../../domain/enums/question-type';
import type { LearningOperationTicketPort } from '../../../../application/ports/learning-operation-ticket.port';
import type { LearningTestSubmissionRepositoryPort } from '../../../../application/ports/player/learning-test-submission.repository.port';
import { SubmitLearningTestUseCase } from '../../../../application/use-cases/player/submit-learning-test.use-case';

describe('SubmitLearningTestUseCase', () => {
  const answers = [
    { questionId: 'q1', kind: QUESTION_TYPE.SINGLE_CHOICE, selectedOptionId: 'a' },
  ] as const;
  const claims = {
    ticketVersion: 1,
    keyVersion: 'v1',
    principalKind: 'GUEST',
    principalId: 'guest-1',
    operationName: 'SUBMIT_TEST',
    resourceId: 'opening-1',
    nonce: 'nonce-1234567890123456',
    payloadHash: 'a'.repeat(64),
    issuedAt: 1,
    admissionDeadline: 1000,
  } as const;
  const tickets: jest.Mocked<LearningOperationTicketPort> = {
    issue: jest.fn(),
    verify: jest.fn(),
    issueOpeningTicket: jest.fn(),
    verifyOpeningTicket: jest.fn(),
    issueTopicExerciseOpeningTicket: jest.fn(),
    verifyTopicExerciseOpeningTicket: jest.fn(),
    deriveCapability: jest.fn(),
    hashCapability: jest.fn(),
  };
  const repository: jest.Mocked<LearningTestSubmissionRepositoryPort> = {
    submit: jest.fn(),
  };
  const useCase = new SubmitLearningTestUseCase(tickets, repository);

  beforeEach(() => jest.clearAllMocks());

  it('should_reject_invalid_answers_before_verifying_ticket', async () => {
    await expect(
      useCase.execute({ openingId: 'opening-1', ticket: 'ticket', answers: 'bad' }),
    ).rejects.toThrow(BadRequestException);
    expect(tickets.verify).not.toHaveBeenCalled();
  });

  it('should_verify_the_full_answer_snapshot_and_submit_one_operation', async () => {
    tickets.verify.mockReturnValue(claims);
    repository.submit.mockResolvedValue({
      attemptId: 'attempt-1',
      resultCapability: 'result-secret',
      submittedAt: new Date(100),
      expiresAt: new Date(200),
      evaluation: {
        score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
        questions: [
          {
            questionId: 'q1',
            kind: QUESTION_TYPE.SINGLE_CHOICE,
            selectedOptionId: 'a',
            correctOptionId: 'a',
            earnedPoints: 1,
            maxPoints: 1,
            isCorrect: true,
          },
        ],
      },
      publishedContent: {
        schemaVersion: 1,
        title: 'Test',
        description: '',
        groups: [],
      },
      playerContent: {
        schemaVersion: 1,
        title: 'Test',
        description: '',
        groups: [],
      },
    });

    const result = await useCase.execute({
      openingId: 'opening-1',
      openingCapability: 'open-secret',
      ticket: 'ticket',
      answers,
    });

    expect(tickets.verify).toHaveBeenCalledWith(
      'ticket',
      expect.objectContaining({
        operationName: 'SUBMIT_TEST',
        resourceId: 'opening-1',
        payloadHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
      expect.any(Number),
      { allowExpiredForReceiptReplay: true },
    );
    expect(repository.submit).toHaveBeenCalledWith({
      claims,
      openingCapability: 'open-secret',
      answers,
    });
    expect(result.attemptId).toBe('attempt-1');
    expect(result.score.percentage).toBe(100);
  });
});
