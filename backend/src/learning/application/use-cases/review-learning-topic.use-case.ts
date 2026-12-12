import { z } from 'zod';
import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_IDENTIFIER_LIMITS } from '../../domain/constant/learning-identifier-limits';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import { LEARNING_PLATFORM_ROLE_CHANGE } from '../../domain/platform/learning-platform-role';
import type { ReviewLearningTopicCommand } from '../commands/review-learning-topic.command';
import type { ReviewedLearningTopic } from '../dto/reviewed-learning-topic';
import type { LearningTopicModerationReaderPort } from '../ports/learning-topic-moderation-reader.port';

const reviewLearningTopicSchema = z.object({
  actorUserId: z.string().trim().min(1).max(LEARNING_PLATFORM_ROLE_CHANGE.MAX_USER_ID_LENGTH),
  topicId: z.string().trim().min(1).max(LEARNING_IDENTIFIER_LIMITS.MAX_ID_LENGTH),
  reason: z.string().nullable().default(null),
  requestId: z.string().uuid(),
});

export class ReviewLearningTopicUseCase {
  constructor(private readonly reader: LearningTopicModerationReaderPort) {}

  async execute(command: ReviewLearningTopicCommand): Promise<ReviewedLearningTopic> {
    const parsed = reviewLearningTopicSchema.safeParse(command);
    if (!parsed.success) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
    }
    const reason = parsed.data.reason ?? null;
    if (reason !== null && !isValidModerationReviewReason(reason)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
    }
    return this.reader.reviewPublishedTopic({ ...parsed.data, reason });
  }
}
