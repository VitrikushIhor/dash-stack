import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type {
  IssuedLearningOperationTicket,
  LearningOperationTicketPort,
} from '../../ports/learning-operation-ticket.port';
import type { IssueLearningTestOpeningTicketCommand } from '../../commands/player/issue-learning-test-opening-ticket.command';

export class IssueLearningTestOpeningTicketUseCase {
  constructor(private readonly ticketPort: LearningOperationTicketPort) {}

  execute(command: IssueLearningTestOpeningTicketCommand): IssuedLearningOperationTicket {
    if (!command.testId) {
      throw new BadRequestException(LEARNING_ERRORS.TEST_ID_IS_REQUIRED);
    }
    if (command.testId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_TEST_ID);
    }
    if (command.actorUserId === '') {
      throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
    }

    return this.ticketPort.issueOpeningTicket(command.testId, command.actorUserId);
  }
}
