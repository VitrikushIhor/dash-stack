import { LEARNING_OPERATION_NAME } from '../../ports/learning-operation-ticket.port';
import type { LearningAuthoringTicketPort } from '../../ports/authoring/learning-authoring-ticket.port';
import type { ChangeLearningTopicVisibilityCommand } from '../../commands/authoring/change-learning-topic-visibility.command';
import type {
  ChangedLearningTopicVisibility,
  LearningTopicVisibilityRepositoryPort,
} from '../../ports/authoring/learning-topic-visibility.repository.port';
import { validateLearningAuthoringOperation } from '../../validation/learning-authoring-operation';

export class ChangeLearningTopicVisibilityUseCase {
  constructor(
    private readonly repository: LearningTopicVisibilityRepositoryPort,
    private readonly tickets: LearningAuthoringTicketPort,
  ) {}

  async execute(
    command: ChangeLearningTopicVisibilityCommand,
  ): Promise<ChangedLearningTopicVisibility> {
    const operation = {
      operationName: LEARNING_OPERATION_NAME.CHANGE_TOPIC_VISIBILITY,
      topicId: command.topicId,
      revision: command.expectedAccessRevision,
      visibility: command.visibility,
    } as const;
    validateLearningAuthoringOperation(operation, command.actorUserId);
    const claims = this.tickets.verifyAuthoringTicket(
      command.ticket,
      operation,
      command.actorUserId,
    );
    return this.repository.changeOwnedTopicVisibility({
      topicId: command.topicId,
      actorUserId: command.actorUserId,
      visibility: command.visibility,
      expectedAccessRevision: command.expectedAccessRevision,
      claims,
    });
  }
}
