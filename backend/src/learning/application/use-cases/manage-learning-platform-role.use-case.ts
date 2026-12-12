import { z } from 'zod';
import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_PLATFORM_AUDIT } from '../../domain/platform/learning-platform-audit';
import {
  LEARNING_PLATFORM_ROLES,
  LEARNING_PLATFORM_ROLE_CHANGE,
} from '../../domain/platform/learning-platform-role';
import type {
  ListLearningPlatformAuditEventsCommand,
  ListLearningPlatformRoleAssignmentsCommand,
  ManageLearningPlatformRoleCommand,
  RevokeLearningPlatformRoleCommand,
} from '../commands/manage-learning-platform-role.command';
import type {
  LearningPlatformAuditEventPage,
  LearningPlatformRoleAssignmentPage,
  ManagedLearningPlatformRole,
} from '../dto/learning-platform-role';
import type { LearningPlatformRoleManagementRepositoryPort } from '../ports/learning-platform-role-management.repository.port';

const LINE_BREAK_OR_TAB_PATTERN = /[\r\n\t]/;

const userIdSchema = z.string().trim().min(1).max(LEARNING_PLATFORM_ROLE_CHANGE.MAX_USER_ID_LENGTH);
const revisionSchema = z.number().int().nonnegative();

const roleOperationFields = {
  actorUserId: userIdSchema,
  targetUserId: userIdSchema,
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
const roleChangeSchema = z.object({
  ...roleOperationFields,
  role: z.enum(LEARNING_PLATFORM_ROLES),
  expectedRevision: revisionSchema.nullable(),
});
const revokeSchema = z.object({
  ...roleOperationFields,
  expectedRevision: revisionSchema,
});
const listSchema = z.object({
  actorUserId: userIdSchema,
  first: z.number().int().min(1).max(LEARNING_PLATFORM_ROLE_CHANGE.MAX_PAGE_SIZE),
  afterUserId: userIdSchema.nullable(),
});
const auditListSchema = z.object({
  actorUserId: userIdSchema,
  first: z.number().int().min(1).max(LEARNING_PLATFORM_AUDIT.HISTORY.MAX_PAGE_SIZE),
  afterCursor: z
    .string()
    .trim()
    .min(1)
    .max(LEARNING_PLATFORM_AUDIT.HISTORY.MAX_CURSOR_LENGTH)
    .nullable(),
});

type Confirmed<T> = T & { readonly confirmation: string };

export type ManageLearningPlatformRoleInput = Confirmed<ManageLearningPlatformRoleCommand>;
export type RevokeLearningPlatformRoleInput = Confirmed<RevokeLearningPlatformRoleCommand>;

export class ManageLearningPlatformRoleUseCase {
  constructor(private readonly repository: LearningPlatformRoleManagementRepositoryPort) {}

  async list(
    input: ListLearningPlatformRoleAssignmentsCommand,
  ): Promise<LearningPlatformRoleAssignmentPage> {
    const parsed = listSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException(LEARNING_ERRORS.INVALID_PLATFORM_ROLE_PAGE);
    return this.repository.listAssignments({
      ...parsed.data,
      afterUserId: parsed.data.afterUserId ?? null,
    });
  }

  async listAuditEvents(
    input: ListLearningPlatformAuditEventsCommand,
  ): Promise<LearningPlatformAuditEventPage> {
    const parsed = auditListSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException(LEARNING_ERRORS.INVALID_PLATFORM_AUDIT_PAGE);
    return this.repository.listAuditEvents({
      ...parsed.data,
      afterCursor: parsed.data.afterCursor ?? null,
    });
  }

  async change(input: ManageLearningPlatformRoleInput): Promise<ManagedLearningPlatformRole> {
    const parsed = roleChangeSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_PLATFORM_ROLE_CHANGE);
    }
    const { confirmation: _confirmation, ...command } = parsed.data;
    return this.repository.changeRole({
      ...command,
      expectedRevision: command.expectedRevision ?? null,
    });
  }

  async revoke(input: RevokeLearningPlatformRoleInput): Promise<ManagedLearningPlatformRole> {
    const parsed = revokeSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_PLATFORM_ROLE_REVOCATION);
    }
    const { confirmation: _confirmation, ...command } = parsed.data;
    return this.repository.revokeRole(command);
  }
}
