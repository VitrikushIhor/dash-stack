import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  isLearningOperationId,
  isNonNegativeRevision,
  isValidLearningId,
} from '../../validation/learning-command-fields';
import type { CopyPublishedTopicExerciseToTopicCommand } from '../../commands/authoring/copy-published-topic-exercise-to-topic.command';
import type {
  CopiedLearningTestToTopic,
  LearningTopicExerciseCopyRepositoryPort,
} from '../../ports/authoring/learning-topic-exercise-copy.repository.port';

const FIRST_TOPIC_VERSION = 1;

function isTopicVersionNumber(versionNumber: number): boolean {
  return Number.isSafeInteger(versionNumber) && versionNumber >= FIRST_TOPIC_VERSION;
}

function validateCopyCommand(command: CopyPublishedTopicExerciseToTopicCommand): void {
  if (!command.actorUserId) {
    throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
  }
  if (!isValidLearningId(command.destinationTopicId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_TARGET);
  }
  const sourceIds = [command.sourceTopicId, command.sourceTestId];
  if (!sourceIds.every(isValidLearningId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE_ID);
  }
  if (!isNonNegativeRevision(command.expectedDestinationRevision)) {
    throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
  }
  if (!isTopicVersionNumber(command.sourceTopicVersion)) {
    throw new BadRequestException(LEARNING_ERRORS.LEARNING_TOPIC_SOURCE_VERSION_MUST_BE_POSITIVE);
  }
  if (!isLearningOperationId(command.operationId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
  }
}

export class CopyPublishedTopicExerciseToTopicUseCase {
  constructor(private readonly repository: LearningTopicExerciseCopyRepositoryPort) {}

  async execute(
    command: CopyPublishedTopicExerciseToTopicCommand,
  ): Promise<CopiedLearningTestToTopic> {
    validateCopyCommand(command);
    return this.repository.copyPublishedTopicExerciseIntoOwnedTopic(command);
  }
}
