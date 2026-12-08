import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type { CopyPublishedTopicExerciseToTopicCommand } from '../commands/copy-published-topic-exercise-to-topic.command';
import type {
  CopiedLearningTestToTopic,
  LearningTopicExerciseCopyRepositoryPort,
} from '../ports/learning-topic-exercise-copy.repository.port';

export class CopyPublishedTopicExerciseToTopicUseCase {
  constructor(private readonly repository: LearningTopicExerciseCopyRepositoryPort) {}

  async execute(
    command: CopyPublishedTopicExerciseToTopicCommand,
  ): Promise<CopiedLearningTestToTopic> {
    if (!command.actorUserId) {
      throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
    }
    if (!command.destinationTopicId || command.destinationTopicId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_TARGET);
    }
    if (!command.sourceTopicId || command.sourceTopicId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE_ID);
    }
    if (!command.sourceTestId || command.sourceTestId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE_ID);
    }
    if (
      !Number.isSafeInteger(command.expectedDestinationRevision) ||
      command.expectedDestinationRevision < 0
    ) {
      throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
    }
    if (!Number.isSafeInteger(command.sourceTopicVersion) || command.sourceTopicVersion < 1) {
      throw new BadRequestException(LEARNING_ERRORS.LEARNING_TOPIC_SOURCE_VERSION_MUST_BE_POSITIVE);
    }
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        command.operationId,
      )
    ) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
    }

    return this.repository.copyPublishedTopicExerciseIntoOwnedTopic(command);
  }
}
