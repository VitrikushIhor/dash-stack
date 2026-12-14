import { LEARNING_OPERATION_NAME } from '../../ports/learning-operation-ticket.port';
import type { LearningAuthoringTicketPort } from '../../ports/authoring/learning-authoring-ticket.port';
import { validateLearningAuthoringOperation } from '../../validation/learning-authoring-operation';
import type { ChangeLearningTestVisibilityCommand } from '../../commands/authoring/change-learning-test-visibility.command';
import type {
  ChangedLearningTestVisibility,
  LearningTestVisibilityRepositoryPort,
} from '../../ports/authoring/learning-test-visibility.repository.port';

export class ChangeLearningTestVisibilityUseCase {
  constructor(
    private readonly repository: LearningTestVisibilityRepositoryPort,
    private readonly tickets: LearningAuthoringTicketPort,
  ) {}

  async execute(
    command: ChangeLearningTestVisibilityCommand,
  ): Promise<ChangedLearningTestVisibility> {
    const operation = {
      operationName: LEARNING_OPERATION_NAME.CHANGE_TEST_VISIBILITY,
      testId: command.testId,
      revision: command.expectedAccessRevision,
      visibility: command.visibility,
    } as const;
    validateLearningAuthoringOperation(operation, command.actorUserId);
    const claims = this.tickets.verifyAuthoringTicket(
      command.ticket,
      operation,
      command.actorUserId,
    );
    return this.repository.changeOwnedTestVisibility({
      testId: command.testId,
      actorUserId: command.actorUserId,
      visibility: command.visibility,
      expectedAccessRevision: command.expectedAccessRevision,
      claims,
    });
  }
}
