import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type {
  ListLearningPlatformAuditEventsCommand,
  ListLearningPlatformRoleAssignmentsCommand,
  ManageLearningPlatformRoleInput,
  RevokeLearningPlatformRoleInput,
} from '../../commands/platform-administration/manage-learning-platform-role.command';
import type {
  LearningPlatformAuditEventPage,
  LearningPlatformRoleAssignmentPage,
  ManagedLearningPlatformRole,
} from '../../dto/platform-administration/learning-platform-role';
import type { LearningPlatformRoleManagementRepositoryPort } from '../../ports/platform-administration/learning-platform-role-management.repository.port';
import {
  auditListSchema,
  listSchema,
  revokeSchema,
  roleChangeSchema,
} from '../../validation/platform-administration/manage-learning-platform-role.schema';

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
