import { InternalErrorException } from '@common/exceptions/domain.exception';
import { parseLearningTopicDraft } from '../../../application/validation/authoring/learning-topic-draft.schema';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type { LearningTopicDraftContent } from '../../../domain/topics/learning-topic-content.types';

// Stored drafts that no longer validate are a server fault, not bad client input.
export function toLearningTopicDraftContentFromPersistence(
  input: unknown,
): LearningTopicDraftContent {
  try {
    return parseLearningTopicDraft(input);
  } catch {
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_DRAFT);
  }
}
