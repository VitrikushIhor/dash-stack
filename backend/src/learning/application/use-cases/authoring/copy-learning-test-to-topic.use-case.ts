import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  isLearningOperationId,
  isNonNegativeRevision,
  isValidLearningId,
} from '../../validation/learning-command-fields';
import { LEARNING_TEST_COPY_SNAPSHOT } from '../../../domain/enums/learning-test-copy-snapshot';
import type { CopyLearningTestToTopicCommand } from '../../commands/authoring/copy-learning-test-to-topic.command';
import type {
  CopiedLearningTestToTopic,
  LearningTopicExerciseCopyRepositoryPort,
} from '../../ports/authoring/learning-topic-exercise-copy.repository.port';

const COPY_SNAPSHOTS: readonly string[] = Object.values(LEARNING_TEST_COPY_SNAPSHOT);

function validateCopyCommand(command: CopyLearningTestToTopicCommand): void {
  if (!command.actorUserId) {
    throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
  }
  if (!isValidLearningId(command.topicId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_TARGET);
  }
  if (!isValidLearningId(command.sourceTestId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE_ID);
  }
  const revisions = [command.expectedTopicRevision, command.expectedSourceRevision];
  if (!revisions.every(isNonNegativeRevision)) {
    throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
  }
  if (!COPY_SNAPSHOTS.includes(command.sourceSnapshot)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE);
  }
  if (!isLearningOperationId(command.operationId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
  }
}

export class CopyLearningTestToTopicUseCase {
  constructor(private readonly repository: LearningTopicExerciseCopyRepositoryPort) {}

  async execute(command: CopyLearningTestToTopicCommand): Promise<CopiedLearningTestToTopic> {
    validateCopyCommand(command);
    return this.repository.copyIntoOwnedTopic(command);
  }
}
