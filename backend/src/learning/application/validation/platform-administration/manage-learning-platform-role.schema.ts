import { actorUserIdSchema } from '../learning-request-fields';
import { z } from 'zod';
import { LEARNING_PLATFORM_AUDIT } from '../../../domain/platform/learning-platform-audit';
import {
  LEARNING_PLATFORM_ROLES,
  LEARNING_PLATFORM_ROLE_CHANGE,
} from '../../../domain/platform/learning-platform-role';

const LINE_BREAK_OR_TAB_PATTERN = /[\r\n\t]/;

const revisionSchema = z.number().int().nonnegative();

const roleOperationFields = {
  actorUserId: actorUserIdSchema,
  targetUserId: actorUserIdSchema,
  reason: z
    .string()
    .trim()
    .min(LEARNING_PLATFORM_ROLE_CHANGE.MIN_REASON_LENGTH)
    .max(LEARNING_PLATFORM_ROLE_CHANGE.MAX_REASON_LENGTH)
    .refine((value) => !LINE_BREAK_OR_TAB_PATTERN.test(value)),
  confirmation: z.literal(LEARNING_PLATFORM_ROLE_CHANGE.CONFIRMATION),
  idempotencyKey: z.string().uuid(),
  requestId: z.string().uuid(),
};
export const roleChangeSchema = z.object({
  ...roleOperationFields,
  role: z.enum(LEARNING_PLATFORM_ROLES),
  expectedRevision: revisionSchema.nullable(),
});
export const revokeSchema = z.object({
  ...roleOperationFields,
  expectedRevision: revisionSchema,
});
export const listSchema = z.object({
  actorUserId: actorUserIdSchema,
  first: z.number().int().min(1).max(LEARNING_PLATFORM_ROLE_CHANGE.MAX_PAGE_SIZE),
  afterUserId: actorUserIdSchema.nullable(),
});
export const auditListSchema = z.object({
  actorUserId: actorUserIdSchema,
  first: z.number().int().min(1).max(LEARNING_PLATFORM_AUDIT.HISTORY.MAX_PAGE_SIZE),
  afterCursor: z
    .string()
    .trim()
    .min(1)
    .max(LEARNING_PLATFORM_AUDIT.HISTORY.MAX_CURSOR_LENGTH)
    .nullable(),
});
