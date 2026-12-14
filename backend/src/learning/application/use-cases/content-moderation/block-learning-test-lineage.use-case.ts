import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { isValidModerationReviewReason } from '../../../domain/moderation/is-valid-review-reason';
import type { BlockLearningTestLineageRequest } from '../../commands/content-moderation/block-learning-test-lineage.command';
import type { BlockedLearningTestLineage } from '../../dto/content-moderation/blocked-learning-test-lineage';
import type { LearningTestLineageBlockerPort } from '../../ports/content-moderation/learning-test-lineage-blocker.port';
import { blockRequestSchema } from '../../validation/content-moderation/block-learning-test-lineage.schema';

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
