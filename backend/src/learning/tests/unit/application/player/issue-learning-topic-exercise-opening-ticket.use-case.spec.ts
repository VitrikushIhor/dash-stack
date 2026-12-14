import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import type { LearningOperationTicketPort } from '../../../../application/ports/learning-operation-ticket.port';
import { IssueLearningTopicExerciseOpeningTicketUseCase } from '../../../../application/use-cases/player/issue-learning-topic-exercise-opening-ticket.use-case';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';

describe('IssueLearningTopicExerciseOpeningTicketUseCase', () => {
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
  const useCase = new IssueLearningTopicExerciseOpeningTicketUseCase(tickets);

  beforeEach(() => jest.clearAllMocks());

  it('should_issue_a_ticket_bound_to_the_topic_test_and_actor', () => {
    const issued = { ticket: 'ticket', admissionDeadline: 10_000 };
    tickets.issueTopicExerciseOpeningTicket.mockReturnValue(issued);

    expect(useCase.execute({ topicId: 'topic-1', testId: 'test-1', actorUserId: 'user-1' })).toBe(
      issued,
    );
    expect(tickets.issueTopicExerciseOpeningTicket).toHaveBeenCalledWith(
      'topic-1',
      'test-1',
      'user-1',
    );
  });

  it('should_reject_an_empty_topic_id_without_issuing_a_ticket', () => {
    expect(() => useCase.execute({ topicId: '', testId: 'test-1' })).toThrow(
      new BadRequestException(LEARNING_ERRORS.TOPIC_ID_IS_REQUIRED),
    );
    expect(tickets.issueTopicExerciseOpeningTicket).not.toHaveBeenCalled();
  });

  it('should_reject_an_empty_test_id_without_issuing_a_ticket', () => {
    expect(() => useCase.execute({ topicId: 'topic-1', testId: '' })).toThrow(
      new BadRequestException(LEARNING_ERRORS.TEST_ID_IS_REQUIRED),
    );
    expect(tickets.issueTopicExerciseOpeningTicket).not.toHaveBeenCalled();
  });
});
