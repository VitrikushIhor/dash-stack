import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import type { LearningTopicOpeningTicketPort } from '../../../../application/ports/player/learning-topic-opening-ticket.port';
import type { LearningOperationTicketClaims } from '../../../../application/ports/learning-operation-ticket.port';
import type { LearningTopicOpeningRepositoryPort } from '../../../../application/ports/player/learning-topic-opening.repository.port';
import { OpenLearningTopicUseCase } from '../../../../application/use-cases/player/open-learning-topic.use-case';

const claims: LearningOperationTicketClaims = {
  ticketVersion: 1,
  keyVersion: 'v1',
  principalKind: 'GUEST',
  principalId: 'guest-1',
  operationName: 'OPEN_TOPIC',
  resourceId: 'topic-1',
  nonce: 'nonce-1',
  payloadHash: 'a'.repeat(64),
  issuedAt: 1_000,
  admissionDeadline: 2_000,
};

describe('OpenLearningTopicUseCase', () => {
  let tickets: jest.Mocked<LearningTopicOpeningTicketPort>;
  let repository: jest.Mocked<LearningTopicOpeningRepositoryPort>;
  let useCase: OpenLearningTopicUseCase;

  beforeEach(() => {
    tickets = {
      issueTopicOpeningTicket: jest.fn(),
      verifyTopicOpeningTicket: jest.fn().mockReturnValue(claims),
      verifyTopicOpeningCapability: jest.fn(),
    };
    repository = { openPublishedTopic: jest.fn() };
    useCase = new OpenLearningTopicUseCase(tickets, repository);
  });

  it('should_verify_topic_ticket_and_open_published_content_for_a_guest', async () => {
    const opened = {
      topicId: 'topic-1',
      versionNumber: 2,
      content: {
        schemaVersion: 1 as const,
        title: 'Future forms',
        description: 'Learn future forms',
        englishLevel: 'B1' as const,
        materials: { schemaVersion: 1 as const, type: 'doc' as const, content: [] },
        exercises: [],
      },
      viewerCanEdit: false,
    };
    repository.openPublishedTopic.mockResolvedValue(opened);

    await expect(
      useCase.execute({
        topicId: 'topic-1',
        ticket: 'signed-ticket',
        excludeFromViewCount: true,
      }),
    ).resolves.toBe(opened);
    expect(tickets.verifyTopicOpeningTicket).toHaveBeenCalledWith(
      'signed-ticket',
      'topic-1',
      undefined,
      expect.any(Number),
      { allowExpiredForReceiptReplay: true },
    );
    expect(repository.openPublishedTopic).toHaveBeenCalledWith({
      topicId: 'topic-1',
      excludeFromViewCount: true,
      claims,
    });
  });

  it('should_bind_topic_ticket_to_the_authenticated_user', async () => {
    await useCase.execute({
      topicId: 'topic-1',
      ticket: 'signed-ticket',
      actorUserId: 'user-1',
      excludeFromViewCount: false,
    });

    expect(tickets.verifyTopicOpeningTicket).toHaveBeenCalledWith(
      'signed-ticket',
      'topic-1',
      'user-1',
      expect.any(Number),
      { allowExpiredForReceiptReplay: true },
    );
    expect(repository.openPublishedTopic).toHaveBeenCalledWith({
      topicId: 'topic-1',
      actorUserId: 'user-1',
      excludeFromViewCount: false,
      claims,
    });
  });

  it('should_reject_a_missing_topic_id_before_verifying_ticket', async () => {
    await expect(
      useCase.execute({ topicId: '', ticket: 'ticket', excludeFromViewCount: false }),
    ).rejects.toEqual(new BadRequestException(LEARNING_ERRORS.TOPIC_ID_IS_REQUIRED));
    expect(tickets.verifyTopicOpeningTicket).not.toHaveBeenCalled();
    expect(repository.openPublishedTopic).not.toHaveBeenCalled();
  });

  it('should_reject_a_missing_ticket_before_repository_access', async () => {
    await expect(
      useCase.execute({ topicId: 'topic-1', ticket: '', excludeFromViewCount: false }),
    ).rejects.toEqual(new BadRequestException(LEARNING_ERRORS.INVALID_OPERATION_TICKET));
    expect(repository.openPublishedTopic).not.toHaveBeenCalled();
  });
});
