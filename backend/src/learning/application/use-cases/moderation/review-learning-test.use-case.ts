import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { isValidModerationReviewReason } from '../../../domain/moderation/is-valid-review-reason';
import type { ReviewLearningTestCommand } from '../../commands/moderation/review-learning-test.command';
import type { ReviewedLearningTest } from '../../dto/moderation/reviewed-learning-test';
import type { LearningTestModerationReaderPort } from '../../ports/moderation/learning-test-moderation-reader.port';
import { reviewLearningTestSchema } from '../../validation/moderation/review-learning-test.schema';

export class ReviewLearningTestUseCase {
  constructor(private readonly reader: LearningTestModerationReaderPort) {}

  async execute(command: ReviewLearningTestCommand): Promise<ReviewedLearningTest> {
    const parsed = reviewLearningTestSchema.safeParse(command);
    if (!parsed.success) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
    }
    const reason = parsed.data.reason ?? null;
    if (reason !== null && !isValidModerationReviewReason(reason)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
    }
    return this.reader.reviewPublishedTest({ ...parsed.data, reason });
  }
}
