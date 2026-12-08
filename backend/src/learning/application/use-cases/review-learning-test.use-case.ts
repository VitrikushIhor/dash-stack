import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type {
  LearningTestModerationReaderPort,
  ReviewLearningTestInput,
} from '../ports/learning-test-moderation-reader.port';

export type { ReviewLearningTestInput } from '../ports/learning-test-moderation-reader.port';

export class ReviewLearningTestUseCase {
  constructor(private readonly reader: LearningTestModerationReaderPort) {}

  async execute(input: ReviewLearningTestInput) {
    const parsed = reviewLearningTestInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
    }
    if (parsed.data.reason !== null && !isValidReviewReason(parsed.data.reason)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
    }
    return this.reader.reviewPublishedTest({
      actorUserId: parsed.data.actorUserId,
      testId: parsed.data.testId,
      reason: parsed.data.reason ?? null,
      requestId: parsed.data.requestId,
    });
  }
}

const reviewLearningTestInputSchema = z.object({
  actorUserId: z.string().trim().min(1).max(128),
  testId: z.string().trim().min(1).max(128),
  reason: z.string().nullable().default(null),
  requestId: z.string().uuid(),
});

export function isValidReviewReason(reason: string): boolean {
  const normalized = reason.trim();
  return normalized.length >= 8 && normalized.length <= 500 && !/[\r\n\t]/u.test(normalized);
}
