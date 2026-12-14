import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { isValidLearningId } from '../../validation/learning-command-fields';
import type { IssuedLearningOperationTicket } from '../../ports/learning-operation-ticket.port';
import type { LearningTopicOpeningTicketPort } from '../../ports/player/learning-topic-opening-ticket.port';
import type { IssueLearningTopicOpeningTicketCommand } from '../../commands/player/issue-learning-topic-opening-ticket.command';

export class IssueLearningTopicOpeningTicketUseCase {
  constructor(private readonly tickets: LearningTopicOpeningTicketPort) {}

  execute(command: IssueLearningTopicOpeningTicketCommand): IssuedLearningOperationTicket {
    if (!command.topicId) throw new BadRequestException(LEARNING_ERRORS.TOPIC_ID_IS_REQUIRED);
    if (!isValidLearningId(command.topicId)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_ID);
    }
    if (command.actorUserId === '')
      throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
    return this.tickets.issueTopicOpeningTicket(command.topicId, command.actorUserId);
  }
}
