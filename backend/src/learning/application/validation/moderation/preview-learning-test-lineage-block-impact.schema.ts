import { actorUserIdSchema, moderationTargetIdSchema } from '../learning-request-fields';
import { z } from 'zod';
import { LEARNING_MODERATION_REVIEW } from '../../../domain/moderation/learning-moderation';

export const previewSchema = z.object({
  actorUserId: actorUserIdSchema,
  testId: moderationTargetIdSchema,
  afterTestId: moderationTargetIdSchema.nullable().default(null),
  first: z.number().int().min(1).max(LEARNING_MODERATION_REVIEW.MAX_LINEAGE_PREVIEW_PAGE_SIZE),
  reason: z.string().nullable().default(null),
  requestId: z.string().uuid(),
});
