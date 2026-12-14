import { actorUserIdSchema, moderationTargetIdSchema } from '../learning-request-fields';
import { z } from 'zod';
import { LEARNING_MODERATION_REVIEW } from '../../../domain/moderation/learning-moderation';

export const blockRequestSchema = z.object({
  actorUserId: actorUserIdSchema,
  testId: moderationTargetIdSchema,
  expectedScopeRevision: z.number().int().nonnegative(),
  reason: z.string().trim(),
  confirmation: z.literal(LEARNING_MODERATION_REVIEW.LINEAGE_BLOCK_CONFIRMATION),
  idempotencyKey: z.string().uuid(),
  requestId: z.string().uuid(),
});
