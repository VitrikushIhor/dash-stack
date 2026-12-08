import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type { RestoreLearningTopicExerciseCommand } from '../commands/restore-learning-topic-exercise.command';
import type {
  LearningTopicExerciseRemovalRepositoryPort,
  RestoredLearningTopicExercise,
} from '../ports/learning-topic-exercise-removal.repository.port';

export class RestoreLearningTopicExerciseUseCase {
  constructor(private readonly repository: LearningTopicExerciseRemovalRepositoryPort) {}

  execute(command: RestoreLearningTopicExerciseCommand): Promise<RestoredLearningTopicExercise> {
    if (!command.actorUserId) {
      throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
    }
    if (!command.topicId || command.topicId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_TARGET);
    }
    if (!command.testId || command.testId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE_ID);
    }
    if (!Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 0) {
      throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
    }
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        command.operationId,
      )
    ) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
    }
    return this.repository.restoreToOwnedTopic(command);
  }
}
