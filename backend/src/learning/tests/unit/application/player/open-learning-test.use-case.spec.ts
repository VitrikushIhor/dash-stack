import { BadRequestException } from '@common/exceptions/domain.exception';
import type {
  LearningOperationTicketClaims,
  LearningOperationTicketPort,
} from '../../../../application/ports/learning-operation-ticket.port';
import type { LearningTestOpeningRepositoryPort } from '../../../../application/ports/player/learning-test-opening.repository.port';
import { OpenLearningTestUseCase } from '../../../../application/use-cases/player/open-learning-test.use-case';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../../domain/enums/question-type';

const publishedContent = {
  schemaVersion: 1,
  title: 'Test',
  description: '',
  groups: [
    {
      groupId: 'group-1',
      title: 'Group',
      instruction: { schemaVersion: 1, type: 'doc', content: [] },
      material: { schemaVersion: 1, type: 'doc', content: [] },
      questions: [
        {
          questionId: 'question-1',
          kind: QUESTION_TYPE.SINGLE_CHOICE,
          prompt: { schemaVersion: 1, type: 'doc', content: [] },
          options: [
            { optionId: 'option-a', label: { schemaVersion: 1, type: 'doc', content: [] } },
            { optionId: 'option-b', label: { schemaVersion: 1, type: 'doc', content: [] } },
          ],
          solution: { correctOptionId: 'option-a' },
          explanation: { schemaVersion: 1, type: 'doc', content: [] },
        },
      ],
    },
  ],
} as const;

const ticketClaims: LearningOperationTicketClaims = {
  ticketVersion: 1,
  keyVersion: 'v1',
  principalKind: 'GUEST',
  principalId: 'guest-1',
  operationName: 'OPEN_TEST',
  resourceId: 'test-1',
  nonce: 'nonce-1',
  payloadHash: 'a'.repeat(64),
  issuedAt: 1_000,
  admissionDeadline: 2_000,
};

describe('OpenLearningTestUseCase', () => {
  const ticketPort: jest.Mocked<LearningOperationTicketPort> = {
    issue: jest.fn(),
    verify: jest.fn(),
    issueOpeningTicket: jest.fn(),
    verifyOpeningTicket: jest.fn(),
    issueTopicExerciseOpeningTicket: jest.fn(),
    verifyTopicExerciseOpeningTicket: jest.fn(),
    deriveCapability: jest.fn(),
    hashCapability: jest.fn(),
  };
  const repository: jest.Mocked<LearningTestOpeningRepositoryPort> = {
    openPublishedTest: jest.fn(),
  };
  const useCase = new OpenLearningTestUseCase(ticketPort, repository);

  beforeEach(() => jest.clearAllMocks());

  it('should_reject_missing_test_id_before_verifying_ticket', async () => {
    await expect(
      useCase.execute({ testId: '', ticket: 'ticket', excludeFromViewCount: false }),
    ).rejects.toThrow(new BadRequestException(LEARNING_ERRORS.TEST_ID_IS_REQUIRED));
    expect(ticketPort.verifyOpeningTicket).not.toHaveBeenCalled();
  });

  it('should_verify_ticket_and_pass_claims_to_repository_for_guest', async () => {
    ticketPort.verifyOpeningTicket.mockReturnValue(ticketClaims);
    repository.openPublishedTest.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'capability',
      expiresAt: new Date(50_000),
      presentationSeed: 'seed-1',
      publishedContent,
      sourceAttribution: { displayName: 'Deleted user', avatarKey: null },
    });

    const result = await useCase.execute({
      testId: 'test-1',
      ticket: 'ticket',
      excludeFromViewCount: false,
    });

    expect(ticketPort.verifyOpeningTicket).toHaveBeenCalledWith(
      'ticket',
      'test-1',
      undefined,
      expect.any(Number),
      { allowExpiredForReceiptReplay: true },
    );
    expect(repository.openPublishedTest).toHaveBeenCalledWith({
      claims: ticketClaims,
      excludeFromViewCount: false,
    });
    expect(result.openingId).toBe('opening-1');
    expect(result.sourceAttribution).toEqual({ displayName: 'Deleted user', avatarKey: null });
    expect(JSON.stringify(result.content)).not.toContain('correctOptionId');
    expect(JSON.stringify(result.content)).not.toContain('explanation');
  });

  it('should_bind_authenticated_opening_to_the_authenticated_user', async () => {
    ticketPort.verifyOpeningTicket.mockReturnValue({
      ...ticketClaims,
      principalKind: 'USER',
      principalId: 'user-1',
    });
    repository.openPublishedTest.mockResolvedValue({
      openingId: 'opening-2',
      openingCapability: null,
      expiresAt: new Date(50_000),
      presentationSeed: 'seed-2',
      publishedContent,
      sourceAttribution: { displayName: 'Learning author', avatarKey: null },
    });

    const result = await useCase.execute({
      testId: 'test-1',
      ticket: 'ticket',
      actorUserId: 'user-1',
      excludeFromViewCount: true,
    });

    expect(result.sourceAttribution).toEqual({ displayName: 'Learning author', avatarKey: null });
    expect(ticketPort.verifyOpeningTicket).toHaveBeenCalledWith(
      'ticket',
      'test-1',
      'user-1',
      expect.any(Number),
      { allowExpiredForReceiptReplay: true },
    );
    expect(repository.openPublishedTest).toHaveBeenCalledWith({
      claims: { ...ticketClaims, principalKind: 'USER', principalId: 'user-1' },
      actorUserId: 'user-1',
      excludeFromViewCount: true,
    });
  });

  it('should_verify_a_ticket_bound_to_the_topic_before_opening_its_exercise', async () => {
    const topicClaims = { ...ticketClaims, operationName: 'OPEN_TOPIC_EXERCISE' as const };
    ticketPort.verifyTopicExerciseOpeningTicket.mockReturnValue(topicClaims);
    repository.openPublishedTest.mockResolvedValue({
      openingId: 'opening-topic',
      openingCapability: 'capability',
      expiresAt: new Date(50_000),
      presentationSeed: 'seed-topic',
      publishedContent,
      sourceAttribution: { displayName: 'Exercise author', avatarKey: null },
    });

    await useCase.execute({
      topicId: 'topic-1',
      testId: 'test-1',
      ticket: 'topic-ticket',
      actorUserId: 'user-1',
      excludeFromViewCount: false,
    });

    expect(ticketPort.verifyTopicExerciseOpeningTicket).toHaveBeenCalledWith(
      'topic-ticket',
      'topic-1',
      'test-1',
      'user-1',
      expect.any(Number),
      { allowExpiredForReceiptReplay: true },
    );
    expect(ticketPort.verifyOpeningTicket).not.toHaveBeenCalled();
    expect(repository.openPublishedTest).toHaveBeenCalledWith({
      topicId: 'topic-1',
      claims: topicClaims,
      actorUserId: 'user-1',
      excludeFromViewCount: false,
    });
  });
});
