import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type { CreateLearningTopicCommand } from '../../commands/authoring/create-learning-topic.command';
import { isLearningOperationId } from '../../validation/learning-command-fields';
import type {
  CreatedLearningTopic,
  LearningTopicCreationRepositoryPort,
} from '../../ports/authoring/learning-topic-creation.repository.port';

export class CreateLearningTopicUseCase {
  constructor(private readonly repository: LearningTopicCreationRepositoryPort) {}

  execute(command: CreateLearningTopicCommand): Promise<CreatedLearningTopic> {
    if (!command.actorUserId) {
      throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
    }
    if (!isLearningOperationId(command.operationId)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
    }
    return this.repository.createOwnedTopic(command);
  }
}
