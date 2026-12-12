import { z } from 'zod';
import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import { LEARNING_MODERATION_REVIEW } from '../../domain/moderation/learning-moderation';
import { LEARNING_PLATFORM_ROLE_CHANGE } from '../../domain/platform/learning-platform-role';
import {
  LEARNING_CONTENT_PURGE_TARGET,
  type PurgeLearningContentRequest,
} from '../commands/purge-learning-content.command';
import type { PurgedLearningContent } from '../dto/purged-learning-content';
import type { LearningContentPurgePort } from '../ports/learning-content-purge.port';

const purgeRequestSchema = z.object({
  actorUserId: z.string().trim().min(1).max(LEARNING_PLATFORM_ROLE_CHANGE.MAX_USER_ID_LENGTH),
  targetKind: z.enum(LEARNING_CONTENT_PURGE_TARGET),
  targetId: z.string().trim().min(1).max(LEARNING_MODERATION_REVIEW.MAX_TEST_ID_LENGTH),
  reason: z.string().trim(),
  confirmation: z.literal(LEARNING_MODERATION_REVIEW.CONTENT_PURGE_CONFIRMATION),
  idempotencyKey: z.string().uuid(),
  requestId: z.string().uuid(),
});

export class PurgeLearningContentUseCase {
  constructor(private readonly purge: LearningContentPurgePort) {}

  async execute(request: PurgeLearningContentRequest): Promise<PurgedLearningContent> {
    const parsed = purgeRequestSchema.safeParse(request);
    if (!parsed.success || !isValidModerationReviewReason(parsed.data.reason)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_CONTENT_PURGE_REQUEST);
    }
    const { confirmation: _confirmation, ...command } = parsed.data;
    return this.purge.purge(command);
  }
}
