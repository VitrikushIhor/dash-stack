import { z } from 'zod';
import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_IDENTIFIER_LIMITS } from '../../domain/constant/learning-identifier-limits';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import { LEARNING_PLATFORM_ROLE_CHANGE } from '../../domain/platform/learning-platform-role';
import type { ReviewLearningTestCommand } from '../commands/review-learning-test.command';
import type { ReviewedLearningTest } from '../dto/reviewed-learning-test';
import type { LearningTestModerationReaderPort } from '../ports/learning-test-moderation-reader.port';

const reviewLearningTestSchema = z.object({
  actorUserId: z.string().trim().min(1).max(LEARNING_PLATFORM_ROLE_CHANGE.MAX_USER_ID_LENGTH),
  testId: z.string().trim().min(1).max(LEARNING_IDENTIFIER_LIMITS.MAX_ID_LENGTH),
  reason: z.string().nullable().default(null),
  requestId: z.string().uuid(),
});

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
