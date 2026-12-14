import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { isValidLearningId } from '../../validation/learning-command-fields';
import type {
  IssuedLearningOperationTicket,
  LearningOperationTicketPort,
} from '../../ports/learning-operation-ticket.port';

export type IssueLearningTopicExerciseOpeningTicketCommand = {
  readonly topicId: string;
  readonly testId: string;
  readonly actorUserId?: string;
};

export class IssueLearningTopicExerciseOpeningTicketUseCase {
  constructor(private readonly tickets: LearningOperationTicketPort) {}

  execute(command: IssueLearningTopicExerciseOpeningTicketCommand): IssuedLearningOperationTicket {
    if (!command.topicId) throw new BadRequestException(LEARNING_ERRORS.TOPIC_ID_IS_REQUIRED);
    if (!isValidLearningId(command.topicId)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_ID);
    }
    if (!command.testId) throw new BadRequestException(LEARNING_ERRORS.TEST_ID_IS_REQUIRED);
    if (!isValidLearningId(command.testId)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_TEST_ID);
    }
    if (command.actorUserId === '')
      throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
    return this.tickets.issueTopicExerciseOpeningTicket(
      command.topicId,
      command.testId,
      command.actorUserId,
    );
  }
}
