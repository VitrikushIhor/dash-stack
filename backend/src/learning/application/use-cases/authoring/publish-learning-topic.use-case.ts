import type { LearningAuthoringTicketPort } from '../../ports/authoring/learning-authoring-ticket.port';
import type { PublishLearningTopicCommand } from '../../commands/authoring/publish-learning-topic.command';
import type {
  LearningTopicPublicationRepositoryPort,
  PublishedLearningTopic,
} from '../../ports/authoring/learning-topic-publication.repository.port';
import { validateLearningAuthoringOperation } from '../../validation/learning-authoring-operation';
import { LEARNING_OPERATION_NAME } from '../../ports/learning-operation-ticket.port';

export class PublishLearningTopicUseCase {
  constructor(
    private readonly repository: LearningTopicPublicationRepositoryPort,
    private readonly tickets: LearningAuthoringTicketPort,
  ) {}

  async execute(command: PublishLearningTopicCommand): Promise<PublishedLearningTopic> {
    const operation = {
      operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC,
      topicId: command.topicId,
      revision: command.expectedRevision,
    } as const;
    validateLearningAuthoringOperation(operation, command.actorUserId);
    const claims = this.tickets.verifyAuthoringTicket(
      command.ticket,
      operation,
      command.actorUserId,
    );
    return this.repository.publishOwnedTopic({
      claims,
      topicId: command.topicId,
      actorUserId: command.actorUserId,
      expectedRevision: command.expectedRevision,
    });
  }
}
