import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_COPY_SNAPSHOT } from '../../domain/enums/learning-test-copy-snapshot';
import type { CopyLearningTestToTopicCommand } from '../commands/copy-learning-test-to-topic.command';
import type {
  CopiedLearningTestToTopic,
  LearningTopicExerciseCopyRepositoryPort,
} from '../ports/learning-topic-exercise-copy.repository.port';

export class CopyLearningTestToTopicUseCase {
  constructor(private readonly repository: LearningTopicExerciseCopyRepositoryPort) {}

  async execute(command: CopyLearningTestToTopicCommand): Promise<CopiedLearningTestToTopic> {
    if (!command.actorUserId) {
      throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
    }
    if (!command.topicId || command.topicId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_TARGET);
    }
    if (!command.sourceTestId || command.sourceTestId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE_ID);
    }
    if (!Number.isSafeInteger(command.expectedTopicRevision) || command.expectedTopicRevision < 0) {
      throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
    }
    if (
      !Number.isSafeInteger(command.expectedSourceRevision) ||
      command.expectedSourceRevision < 0
    ) {
      throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
    }
    if (!Object.values(LEARNING_TEST_COPY_SNAPSHOT).includes(command.sourceSnapshot)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE);
    }
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        command.operationId,
      )
    ) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
    }

    return this.repository.copyIntoOwnedTopic(command);
  }
}
