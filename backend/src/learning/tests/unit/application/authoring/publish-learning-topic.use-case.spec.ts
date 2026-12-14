import type { LearningAuthoringTicketPort } from '../../../../application/ports/authoring/learning-authoring-ticket.port';
import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import type { PublishLearningTopicCommand } from '../../../../application/commands/authoring/publish-learning-topic.command';
import type { LearningTopicPublicationRepositoryPort } from '../../../../application/ports/authoring/learning-topic-publication.repository.port';
import { PublishLearningTopicUseCase } from '../../../../application/use-cases/authoring/publish-learning-topic.use-case';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { createAuthoringClaims } from '../../../fixtures/learning-operation-tickets';

describe('PublishLearningTopicUseCase', () => {
  let repository: jest.Mocked<LearningTopicPublicationRepositoryPort>;
  let tickets: jest.Mocked<LearningAuthoringTicketPort>;
  let useCase: PublishLearningTopicUseCase;

  const command: PublishLearningTopicCommand = {
    topicId: 'topic-1',
    ticket: 'signed-ticket',
    actorUserId: 'user-1',
    expectedRevision: 4,
  };
  const claims = createAuthoringClaims(
    { operationName: 'PUBLISH_TOPIC', topicId: 'topic-1', revision: 4 },
    'user-1',
  );

  beforeEach(() => {
    repository = { publishOwnedTopic: jest.fn() };
    tickets = {
      issueAuthoringTicket: jest.fn(),
      verifyAuthoringTicket: jest.fn().mockReturnValue(claims),
    };
    useCase = new PublishLearningTopicUseCase(repository, tickets);
  });

  it('should_publish_the_expected_topic_revision_for_the_actor', async () => {
    const published = { topicId: 'topic-1', versionNumber: 2 };
    repository.publishOwnedTopic.mockResolvedValue(published);

    await expect(useCase.execute(command)).resolves.toBe(published);
    expect(tickets.verifyAuthoringTicket).toHaveBeenCalledWith(
      command.ticket,
      { operationName: 'PUBLISH_TOPIC', topicId: command.topicId, revision: 4 },
      command.actorUserId,
    );
    expect(repository.publishOwnedTopic).toHaveBeenCalledWith({
      claims,
      topicId: command.topicId,
      actorUserId: command.actorUserId,
      expectedRevision: command.expectedRevision,
    });
  });

  it.each([-1, 0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'should_reject_before_publishing_when_revision_is_invalid_%s',
    async (expectedRevision) => {
      await expect(useCase.execute({ ...command, expectedRevision })).rejects.toThrow(
        LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE,
      );
      expect(repository.publishOwnedTopic).not.toHaveBeenCalled();
    },
  );

  it('should_reject_a_missing_actor_before_verifying_a_ticket', async () => {
    await expect(useCase.execute({ ...command, actorUserId: '' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(tickets.verifyAuthoringTicket).not.toHaveBeenCalled();
  });
});
