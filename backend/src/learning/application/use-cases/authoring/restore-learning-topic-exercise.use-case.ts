import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type { RestoreLearningTopicExerciseCommand } from '../../commands/authoring/restore-learning-topic-exercise.command';
import type {
  LearningTopicExerciseRemovalRepositoryPort,
  RestoredLearningTopicExercise,
} from '../../ports/authoring/learning-topic-exercise-removal.repository.port';
import {
  isLearningOperationId,
  isNonNegativeRevision,
  isValidLearningId,
} from '../../validation/learning-command-fields';

function validateRestoreCommand(command: RestoreLearningTopicExerciseCommand): void {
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
  if (!isLearningOperationId(command.operationId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
  }
}

export class RestoreLearningTopicExerciseUseCase {
  constructor(private readonly repository: LearningTopicExerciseRemovalRepositoryPort) {}

  execute(command: RestoreLearningTopicExerciseCommand): Promise<RestoredLearningTopicExercise> {
    validateRestoreCommand(command);
    return this.repository.restoreToOwnedTopic(command);
  }
}
