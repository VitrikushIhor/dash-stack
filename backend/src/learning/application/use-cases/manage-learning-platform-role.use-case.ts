import { z } from 'zod';
import { BadRequestException } from '../../../common/exceptions/domain.exception';
import {
  LEARNING_PLATFORM_ROLES,
  type LearningPlatformRoleManagementRepositoryPort,
  type LearningPlatformRoleAssignmentPage,
  type LearningPlatformAuditEventPage,
  type ManageLearningPlatformRoleCommand,
  type ManagedLearningPlatformRole,
  type RevokeLearningPlatformRoleCommand,
} from '../ports/learning-platform-role-management.repository.port';

const confirmation = 'CONFIRM_PLATFORM_ROLE_CHANGE';
const roleChangeFields = {
  actorUserId: z.string().trim().min(1).max(128),
  targetUserId: z.string().trim().min(1).max(128),
  reason: z
    .string()
    .trim()
    .min(8)
    .max(500)
    .refine((value) => !/[\r\n\t]/.test(value)),
  confirmation: z.literal(confirmation),
  idempotencyKey: z.string().uuid(),
  requestId: z.string().uuid(),
};
const roleChangeSchema = z.object({
  ...roleChangeFields,
  role: z.enum(LEARNING_PLATFORM_ROLES),
  expectedRevision: z.number().int().nonnegative().nullable(),
});
const revokeSchema = z.object({
  ...roleChangeFields,
  expectedRevision: z.number().int().nonnegative(),
});
const listSchema = z.object({
  actorUserId: z.string().trim().min(1).max(128),
  first: z.number().int().min(1).max(100),
  afterUserId: z.string().trim().min(1).max(128).nullable(),
});
const auditListSchema = z.object({
  actorUserId: z.string().trim().min(1).max(128),
  first: z.number().int().min(1).max(100),
  afterCursor: z.string().trim().min(1).max(512).nullable(),
});

export interface ListLearningPlatformRoleAssignmentsInput {
  readonly actorUserId: string;
  readonly first: number;
  readonly afterUserId: string | null;
}
export interface ListLearningPlatformAuditEventsInput {
  readonly actorUserId: string;
  readonly first: number;
  readonly afterCursor: string | null;
}

export type ManageLearningPlatformRoleInput = ManageLearningPlatformRoleCommand & {
  readonly confirmation: string;
};

export type RevokeLearningPlatformRoleInput = RevokeLearningPlatformRoleCommand & {
  readonly confirmation: string;
};

export class ManageLearningPlatformRoleUseCase {
  constructor(private readonly repository: LearningPlatformRoleManagementRepositoryPort) {}

  async list(
    input: ListLearningPlatformRoleAssignmentsInput,
  ): Promise<LearningPlatformRoleAssignmentPage> {
    const parsed = listSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException('Invalid platform role assignment page');
    return this.repository.listAssignments(
      parsed.data.actorUserId,
      parsed.data.first,
      parsed.data.afterUserId ?? null,
    );
  }

  async listAuditEvents(
    input: ListLearningPlatformAuditEventsInput,
  ): Promise<LearningPlatformAuditEventPage> {
    const parsed = auditListSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException('Invalid platform audit event page');
    return this.repository.listAuditEvents(
      parsed.data.actorUserId,
      parsed.data.first,
      parsed.data.afterCursor ?? null,
    );
  }

  async change(input: ManageLearningPlatformRoleInput): Promise<ManagedLearningPlatformRole> {
    const parsed = roleChangeSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException('Invalid platform role change request');
    const command: ManageLearningPlatformRoleCommand = {
      actorUserId: parsed.data.actorUserId,
      targetUserId: parsed.data.targetUserId,
      role: parsed.data.role,
      expectedRevision: parsed.data.expectedRevision ?? null,
      reason: parsed.data.reason,
      idempotencyKey: parsed.data.idempotencyKey,
      requestId: parsed.data.requestId,
    };
    return this.repository.changeRole(command);
  }

  async revoke(input: RevokeLearningPlatformRoleInput): Promise<ManagedLearningPlatformRole> {
    const parsed = revokeSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException('Invalid platform role revocation request');
    const command: RevokeLearningPlatformRoleCommand = {
      actorUserId: parsed.data.actorUserId,
      targetUserId: parsed.data.targetUserId,
      expectedRevision: parsed.data.expectedRevision,
      reason: parsed.data.reason,
      idempotencyKey: parsed.data.idempotencyKey,
      requestId: parsed.data.requestId,
    };
    return this.repository.revokeRole(command);
  }
}
