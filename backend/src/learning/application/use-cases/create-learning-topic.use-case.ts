import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type { CreateLearningTopicCommand } from '../commands/create-learning-topic.command';
import type {
  CreatedLearningTopic,
  LearningTopicCreationRepositoryPort,
} from '../ports/learning-topic-creation.repository.port';

export class CreateLearningTopicUseCase {
  constructor(private readonly repository: LearningTopicCreationRepositoryPort) {}

  execute(command: CreateLearningTopicCommand): Promise<CreatedLearningTopic> {
    if (!command.actorUserId) {
      throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
    }
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        command.operationId,
      )
    ) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
    }
    return this.repository.createOwnedTopic(command);
  }
}
