import type {
  LearningAuthoringOperation,
  LearningAuthoringTicketPort,
} from '../ports/learning-authoring-ticket.port';
import type { IssuedLearningOperationTicket } from '../ports/learning-operation-ticket.port';
import { validateLearningAuthoringOperation } from '../validation/learning-authoring-operation';

export class IssueLearningTestAuthoringTicketUseCase {
  constructor(private readonly tickets: LearningAuthoringTicketPort) {}
  execute(
    operation: LearningAuthoringOperation,
    actorUserId: string,
  ): IssuedLearningOperationTicket {
    validateLearningAuthoringOperation(operation, actorUserId);
    return this.tickets.issueAuthoringTicket(operation, actorUserId);
  }
}
