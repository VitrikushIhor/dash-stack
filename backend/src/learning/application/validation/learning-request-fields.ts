import { z } from 'zod';
import { LEARNING_MODERATION_REVIEW } from '../../domain/moderation/learning-moderation';
import { LEARNING_PLATFORM_ROLE_CHANGE } from '../../domain/platform/learning-platform-role';

export const actorUserIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(LEARNING_PLATFORM_ROLE_CHANGE.MAX_USER_ID_LENGTH);

export const moderationTargetIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(LEARNING_MODERATION_REVIEW.MAX_TEST_ID_LENGTH);
