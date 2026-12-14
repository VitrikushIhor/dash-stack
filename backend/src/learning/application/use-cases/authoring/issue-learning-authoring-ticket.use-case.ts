import type {
  LearningAuthoringOperation,
  LearningAuthoringTicketPort,
} from '../../ports/authoring/learning-authoring-ticket.port';
import type { IssuedLearningOperationTicket } from '../../ports/learning-operation-ticket.port';
import { validateLearningAuthoringOperation } from '../../validation/learning-authoring-operation';

export class IssueLearningAuthoringTicketUseCase {
  constructor(private readonly tickets: LearningAuthoringTicketPort) {}
  execute(
    operation: LearningAuthoringOperation,
    actorUserId: string,
  ): IssuedLearningOperationTicket {
    validateLearningAuthoringOperation(operation, actorUserId);
    return this.tickets.issueAuthoringTicket(operation, actorUserId);
  }
}
