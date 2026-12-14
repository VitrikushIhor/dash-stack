import { actorUserIdSchema } from '../learning-request-fields';
import { z } from 'zod';
import { LEARNING_IDENTIFIER_LIMITS } from '../../../domain/constant/learning-identifier-limits';

export const reviewLearningTestSchema = z.object({
  actorUserId: actorUserIdSchema,
  testId: z.string().trim().min(1).max(LEARNING_IDENTIFIER_LIMITS.MAX_ID_LENGTH),
  reason: z.string().nullable().default(null),
  requestId: z.string().uuid(),
});
