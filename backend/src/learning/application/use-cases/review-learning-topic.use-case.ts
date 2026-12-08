import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type {
  LearningTopicModerationReaderPort,
  ReviewLearningTopicInput,
} from '../ports/learning-topic-moderation-reader.port';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';

export class ReviewLearningTopicUseCase {
  constructor(private readonly reader: LearningTopicModerationReaderPort) {}

  async execute(input: ReviewLearningTopicInput) {
    const parsed = reviewLearningTopicInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
    }
    if (parsed.data.reason !== null && !isValidModerationReviewReason(parsed.data.reason)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
    }
    return this.reader.reviewPublishedTopic({
      actorUserId: parsed.data.actorUserId,
      topicId: parsed.data.topicId,
      reason: parsed.data.reason ?? null,
      requestId: parsed.data.requestId,
    });
  }
}

const reviewLearningTopicInputSchema = z.object({
  actorUserId: z.string().trim().min(1).max(128),
  topicId: z.string().trim().min(1).max(128),
  reason: z.string().nullable().default(null),
  requestId: z.string().uuid(),
});
