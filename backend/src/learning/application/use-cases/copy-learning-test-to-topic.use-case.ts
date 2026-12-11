import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_IDENTIFIER_LIMITS } from '../../domain/constant/learning-identifier-limits';
import { LEARNING_TEST_COPY_SNAPSHOT } from '../../domain/enums/learning-test-copy-snapshot';
import type { CopyLearningTestToTopicCommand } from '../commands/copy-learning-test-to-topic.command';
import type {
  CopiedLearningTestToTopic,
  LearningTopicExerciseCopyRepositoryPort,
} from '../ports/learning-topic-exercise-copy.repository.port';

const OPERATION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const COPY_SNAPSHOTS: readonly string[] = Object.values(LEARNING_TEST_COPY_SNAPSHOT);

function isValidId(id: string): boolean {
  return id.length > 0 && id.length <= LEARNING_IDENTIFIER_LIMITS.MAX_ID_LENGTH;
}

function isNonNegativeRevision(revision: number): boolean {
  return Number.isSafeInteger(revision) && revision >= 0;
}

function validateCopyCommand(command: CopyLearningTestToTopicCommand): void {
  if (!command.actorUserId) {
    throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
  }
  if (!isValidId(command.topicId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_TARGET);
  }
  if (!isValidId(command.sourceTestId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE_ID);
  }
  const revisions = [command.expectedTopicRevision, command.expectedSourceRevision];
  if (!revisions.every(isNonNegativeRevision)) {
    throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
  }
  if (!COPY_SNAPSHOTS.includes(command.sourceSnapshot)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE);
  }
  if (!OPERATION_ID_PATTERN.test(command.operationId)) {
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
