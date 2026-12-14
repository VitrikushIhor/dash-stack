import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  isLearningTopicDeletionChoice,
  type DeleteLearningTopicCommand,
} from '../../commands/authoring/delete-learning-topic.command';
import type { DeletedLearningTopic } from '../../dto/authoring/deleted-learning-topic';
import type { LearningTopicDeletionPort } from '../../ports/authoring/learning-topic-deletion.port';
import {
  isLearningOperationId,
  isNonNegativeRevision,
  isValidLearningId,
} from '../../validation/learning-command-fields';

function validateDeleteCommand(command: DeleteLearningTopicCommand): void {
  if (!command.actorUserId) {
    throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
  }
  if (!isValidLearningId(command.topicId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_ID);
  }
  if (!isNonNegativeRevision(command.expectedRevision)) {
    throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
  }
  if (!isLearningTopicDeletionChoice(command.choice)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_DELETION_CHOICE);
  }
  if (!isLearningOperationId(command.operationId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
  }
}

export class DeleteLearningTopicUseCase {
  constructor(private readonly deletion: LearningTopicDeletionPort) {}

  execute(command: DeleteLearningTopicCommand): Promise<DeletedLearningTopic> {
    validateDeleteCommand(command);
    return this.deletion.deleteOwnedTopic(command);
  }
}
