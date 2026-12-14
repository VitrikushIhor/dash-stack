import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  LEARNING_TOPIC_EXERCISE_REMOVAL,
  type RemoveLearningTopicExerciseCommand,
} from '../../commands/authoring/remove-learning-topic-exercise.command';
import type {
  LearningTopicExerciseRemovalRepositoryPort,
  RemovedLearningTopicExercise,
} from '../../ports/authoring/learning-topic-exercise-removal.repository.port';
import {
  isLearningOperationId,
  isNonNegativeRevision,
  isValidLearningId,
} from '../../validation/learning-command-fields';

const REMOVAL_CHOICES: readonly string[] = Object.values(LEARNING_TOPIC_EXERCISE_REMOVAL);

function validateRemovalCommand(command: RemoveLearningTopicExerciseCommand): void {
  if (!command.actorUserId) {
    throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
  }
  if (!isValidLearningId(command.topicId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_TARGET);
  }
  if (!isValidLearningId(command.testId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE_ID);
  }
  if (!isNonNegativeRevision(command.expectedRevision)) {
    throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
  }
  if (!REMOVAL_CHOICES.includes(command.choice)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_EXERCISE_REMOVAL_CHOICE);
  }
  if (!isLearningOperationId(command.operationId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
  }
}

export class RemoveLearningTopicExerciseUseCase {
  constructor(private readonly repository: LearningTopicExerciseRemovalRepositoryPort) {}

  execute(command: RemoveLearningTopicExerciseCommand): Promise<RemovedLearningTopicExercise> {
    validateRemovalCommand(command);
    return this.repository.removeFromOwnedTopic(command);
  }
}
