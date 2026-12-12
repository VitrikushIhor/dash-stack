import { z } from 'zod';
import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import { LEARNING_MODERATION_REVIEW } from '../../domain/moderation/learning-moderation';
import { LEARNING_PLATFORM_ROLE_CHANGE } from '../../domain/platform/learning-platform-role';
import type { BlockLearningTestLineageRequest } from '../commands/block-learning-test-lineage.command';
import type { BlockedLearningTestLineage } from '../dto/blocked-learning-test-lineage';
import type { LearningTestLineageBlockerPort } from '../ports/learning-test-lineage-blocker.port';

const blockRequestSchema = z.object({
  actorUserId: z.string().trim().min(1).max(LEARNING_PLATFORM_ROLE_CHANGE.MAX_USER_ID_LENGTH),
  testId: z.string().trim().min(1).max(LEARNING_MODERATION_REVIEW.MAX_TEST_ID_LENGTH),
  expectedScopeRevision: z.number().int().nonnegative(),
  reason: z.string().trim(),
  confirmation: z.literal(LEARNING_MODERATION_REVIEW.LINEAGE_BLOCK_CONFIRMATION),
  idempotencyKey: z.string().uuid(),
  requestId: z.string().uuid(),
});

export class BlockLearningTestLineageUseCase {
  constructor(private readonly blocker: LearningTestLineageBlockerPort) {}

  async execute(request: BlockLearningTestLineageRequest): Promise<BlockedLearningTestLineage> {
    const parsed = blockRequestSchema.safeParse(request);
    if (!parsed.success) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
    }
    const { confirmation: _confirmation, ...command } = parsed.data;
    if (!isValidModerationReviewReason(command.reason)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
    }
    return this.blocker.blockTestLineage(command);
  }
}
