import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  LEARNING_TOPIC_EXERCISE_REMOVAL,
  type RemoveLearningTopicExerciseCommand,
} from '../commands/remove-learning-topic-exercise.command';
import type {
  LearningTopicExerciseRemovalRepositoryPort,
  RemovedLearningTopicExercise,
} from '../ports/learning-topic-exercise-removal.repository.port';

export class RemoveLearningTopicExerciseUseCase {
  constructor(private readonly repository: LearningTopicExerciseRemovalRepositoryPort) {}

  execute(command: RemoveLearningTopicExerciseCommand): Promise<RemovedLearningTopicExercise> {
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
    if (!Object.values(LEARNING_TOPIC_EXERCISE_REMOVAL).includes(command.choice)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_EXERCISE_REMOVAL_CHOICE);
    }
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        command.operationId,
      )
    ) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
    }
    return this.repository.removeFromOwnedTopic(command);
  }
}
