import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import type { LearningTopicOpeningTicketPort } from '../../../../application/ports/player/learning-topic-opening-ticket.port';
import { IssueLearningTopicOpeningTicketUseCase } from '../../../../application/use-cases/player/issue-learning-topic-opening-ticket.use-case';

describe('IssueLearningTopicOpeningTicketUseCase', () => {
  let tickets: jest.Mocked<LearningTopicOpeningTicketPort>;
  let useCase: IssueLearningTopicOpeningTicketUseCase;

  beforeEach(() => {
    tickets = {
      issueTopicOpeningTicket: jest
        .fn()
        .mockReturnValue({ ticket: 'signed-ticket', admissionDeadline: 1_000 }),
      verifyTopicOpeningTicket: jest.fn(),
      verifyTopicOpeningCapability: jest.fn(),
    };
    useCase = new IssueLearningTopicOpeningTicketUseCase(tickets);
  });

  it('should_issue_a_ticket_for_a_guest_topic_open', () => {
    expect(useCase.execute({ topicId: 'topic-1' })).toEqual({
      ticket: 'signed-ticket',
      admissionDeadline: 1_000,
    });
    expect(tickets.issueTopicOpeningTicket).toHaveBeenCalledWith('topic-1', undefined);
  });

  it('should_bind_the_ticket_to_an_authenticated_actor', () => {
    useCase.execute({ topicId: 'topic-1', actorUserId: 'user-1' });
    expect(tickets.issueTopicOpeningTicket).toHaveBeenCalledWith('topic-1', 'user-1');
  });

  it('should_reject_an_empty_topic_id', () => {
    expect(() => useCase.execute({ topicId: '' })).toThrow(
      new BadRequestException(LEARNING_ERRORS.TOPIC_ID_IS_REQUIRED),
    );
    expect(tickets.issueTopicOpeningTicket).not.toHaveBeenCalled();
  });

  it('should_reject_an_overlong_topic_id', () => {
    expect(() => useCase.execute({ topicId: 'x'.repeat(257) })).toThrow(
      new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_ID),
    );
    expect(tickets.issueTopicOpeningTicket).not.toHaveBeenCalled();
  });
});
