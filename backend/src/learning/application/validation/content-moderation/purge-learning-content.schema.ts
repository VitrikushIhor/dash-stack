import { actorUserIdSchema, moderationTargetIdSchema } from '../learning-request-fields';
import { z } from 'zod';
import { LEARNING_MODERATION_REVIEW } from '../../../domain/moderation/learning-moderation';
import { LEARNING_CONTENT_PURGE_TARGET } from '../../commands/content-moderation/purge-learning-content.command';

export const purgeRequestSchema = z.object({
  actorUserId: actorUserIdSchema,
  targetKind: z.enum(LEARNING_CONTENT_PURGE_TARGET),
  targetId: moderationTargetIdSchema,
  reason: z.string().trim(),
  confirmation: z.literal(LEARNING_MODERATION_REVIEW.CONTENT_PURGE_CONFIRMATION),
  idempotencyKey: z.string().uuid(),
  requestId: z.string().uuid(),
});
