import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import type { LearningOperationTicketPort } from '../../../../application/ports/learning-operation-ticket.port';
import { IssueLearningTestOpeningTicketUseCase } from '../../../../application/use-cases/player/issue-learning-test-opening-ticket.use-case';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';

describe('IssueLearningTestOpeningTicketUseCase', () => {
  let ticketPort: jest.Mocked<LearningOperationTicketPort>;
  let useCase: IssueLearningTestOpeningTicketUseCase;

  beforeEach(() => {
    ticketPort = {
      issue: jest.fn(),
      verify: jest.fn(),
      issueOpeningTicket: jest.fn(),
      verifyOpeningTicket: jest.fn(),
      issueTopicExerciseOpeningTicket: jest.fn(),
      verifyTopicExerciseOpeningTicket: jest.fn(),
      deriveCapability: jest.fn(),
      hashCapability: jest.fn(),
    };
    useCase = new IssueLearningTestOpeningTicketUseCase(ticketPort);
  });

  it('should_issue_a_guest_ticket_bound_to_the_requested_test', () => {
    const issued = { ticket: 'signed-ticket', admissionDeadline: 1_800_043_200_000 };
    ticketPort.issueOpeningTicket.mockReturnValue(issued);

    expect(useCase.execute({ testId: 'test-1' })).toBe(issued);
    expect(ticketPort.issueOpeningTicket).toHaveBeenCalledWith('test-1', undefined);
  });

  it('should_bind_an_authenticated_ticket_to_the_actor', async () => {
    ticketPort.issueOpeningTicket.mockReturnValue({
      ticket: 'signed-ticket',
      admissionDeadline: 1_800_043_200_000,
    });

    await useCase.execute({ testId: 'test-1', actorUserId: 'user-1' });

    expect(ticketPort.issueOpeningTicket).toHaveBeenCalledWith('test-1', 'user-1');
  });

  it.each([
    { testId: '', actorUserId: undefined, message: LEARNING_ERRORS.TEST_ID_IS_REQUIRED },
    { testId: 'test-1', actorUserId: '', message: LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED },
  ])('should_reject_invalid_ticket_scope', ({ testId, actorUserId, message }) => {
    expect(() => useCase.execute({ testId, actorUserId })).toThrow(BadRequestException);
    expect(() => useCase.execute({ testId, actorUserId })).toThrow(message);
    expect(ticketPort.issueOpeningTicket).not.toHaveBeenCalled();
  });
});
