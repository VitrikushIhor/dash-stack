import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { isValidModerationReviewReason } from '../../../domain/moderation/is-valid-review-reason';
import type { ReviewLearningTopicCommand } from '../../commands/content-moderation/review-learning-topic.command';
import type { ReviewedLearningTopic } from '../../dto/content-moderation/reviewed-learning-topic';
import type { LearningTopicModerationReaderPort } from '../../ports/content-moderation/learning-topic-moderation-reader.port';
import { reviewLearningTopicSchema } from '../../validation/content-moderation/review-learning-topic.schema';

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
