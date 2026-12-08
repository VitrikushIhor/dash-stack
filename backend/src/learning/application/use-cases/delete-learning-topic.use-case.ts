import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  LEARNING_TOPIC_DELETION_CHOICE,
  type DeleteLearningTopicCommand,
} from '../commands/delete-learning-topic.command';
import type {
  DeletedLearningTopic,
  LearningTopicDeletionPort,
} from '../ports/learning-topic-deletion.port';

export class DeleteLearningTopicUseCase {
  constructor(private readonly deletion: LearningTopicDeletionPort) {}

  execute(command: DeleteLearningTopicCommand): Promise<DeletedLearningTopic> {
    if (!command.actorUserId) {
      throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
    }
    if (!command.topicId || command.topicId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_TARGET);
    }
    if (!Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 0) {
      throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
    }
    if (!Object.values(LEARNING_TOPIC_DELETION_CHOICE).includes(command.choice)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_DELETION_CHOICE);
    }
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        command.operationId,
      )
    ) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
    }
    return this.deletion.deleteOwnedTopic(command);
  }
}
