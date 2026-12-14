import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type { SaveLearningTopicDraftCommand } from '../../commands/authoring/save-learning-topic-draft.command';
import type {
  LearningTopicDraftRepositoryPort,
  SavedLearningTopicDraft,
} from '../../ports/authoring/learning-topic-draft.repository.port';
import { parseLearningTopicDraft } from '../../validation/authoring/learning-topic-draft.schema';
import { LEARNING_TOPIC_LIMITS } from '../../../domain/topics/learning-topic-limits';
import { hasUniqueIds } from '../../../domain/topics/learning-topic-exercise-order';
import { isValidLearningId } from '../../validation/learning-command-fields';

function isValidExerciseOrder(order: readonly string[]): boolean {
  if (order.length > LEARNING_TOPIC_LIMITS.MAX_EXERCISES) return false;
  return order.every(isValidLearningId) && hasUniqueIds(order);
}

export class SaveLearningTopicDraftUseCase {
  constructor(private readonly repository: LearningTopicDraftRepositoryPort) {}

  async execute(command: SaveLearningTopicDraftCommand): Promise<SavedLearningTopicDraft> {
    if (!Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 0) {
      throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
    }
    if (command.exerciseOrder !== undefined && !isValidExerciseOrder(command.exerciseOrder)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_EXERCISE_ORDER);
    }

    const content = parseLearningTopicDraft(command.content);
    return this.repository.saveOwnedDraft({
      topicId: command.topicId,
      actorUserId: command.actorUserId,
      expectedRevision: command.expectedRevision,
      content,
      ...(command.exerciseOrder === undefined ? {} : { exerciseOrder: command.exerciseOrder }),
    });
  }
}
