import { actorUserIdSchema, moderationTargetIdSchema } from '../learning-request-fields';
import { z } from 'zod';
import { LEARNING_MODERATION_REVIEW } from '../../../domain/moderation/learning-moderation';

export const resolutionRequestSchema = z.object({
  actorUserId: actorUserIdSchema,
  caseId: moderationTargetIdSchema,
  reason: z.string().trim(),
  confirmation: z.literal(LEARNING_MODERATION_REVIEW.CASE_RESOLUTION_CONFIRMATION),
  idempotencyKey: z.string().uuid(),
  requestId: z.string().uuid(),
});
