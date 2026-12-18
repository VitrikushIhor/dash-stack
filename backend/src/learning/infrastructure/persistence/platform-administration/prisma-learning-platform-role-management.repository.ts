import { Prisma, PrismaClient } from '@prisma/client';
import { addYears } from 'date-fns';
import {
  ConflictException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '../../../../common/exceptions/domain.exception';
import type {
  ListLearningPlatformAuditEventsCommand,
  ListLearningPlatformRoleAssignmentsCommand,
  ManageLearningPlatformRoleCommand,
  RevokeLearningPlatformRoleCommand,
} from '../../../application/commands/platform-administration/manage-learning-platform-role.command';
import type {
  LearningPlatformAuditEventPage,
  LearningPlatformRoleAssignmentPage,
  ManagedLearningPlatformRole,
  MyLearningPlatformRole,
} from '../../../application/dto/platform-administration/learning-platform-role';
import type { LearningPlatformRoleManagementRepositoryPort } from '../../../application/ports/platform-administration/learning-platform-role-management.repository.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  LEARNING_PLATFORM_AUDIT,
  learningPlatformUserActorKey,
  type LearningPlatformAuditAction,
} from '../../../domain/platform/learning-platform-audit';
import {
  LEARNING_PLATFORM_ROLE,
  LEARNING_PLATFORM_ROLE_CHANGE,
  isLearningPlatformRole,
  type LearningPlatformRole,
} from '../../../domain/platform/learning-platform-role';
import {
  assertAnotherPlatformAdminExists,
  lockLearningPlatformRoles,
} from './learning-platform-role-lock';
import {
  decodeLearningPlatformAuditCursor,
  encodeLearningPlatformAuditCursor,
  type LearningPlatformAuditCursor,
} from './learning-platform-audit-cursor';

const { ACTION } = LEARNING_PLATFORM_AUDIT;
const CHANGE_ACTIONS: readonly string[] = [
  ACTION.PLATFORM_ROLE_ASSIGNED,
  ACTION.PLATFORM_ROLE_CHANGED,
  ACTION.PLATFORM_ROLE_UNCHANGED,
];
const REVOKE_ACTIONS: readonly string[] = [ACTION.PLATFORM_ROLE_REVOKED];
const ROLE_OPERATION_ACTIONS = [...CHANGE_ACTIONS, ...REVOKE_ACTIONS];

function auditEventsAfter(
  cursor: LearningPlatformAuditCursor | null,
): Prisma.PlatformAuditEventWhereInput {
  if (cursor === null) return {};
  return {
    OR: [
      { occurredAt: { lt: cursor.occurredAt } },
      { occurredAt: cursor.occurredAt, id: { lt: cursor.id } },
    ],
  };
}

type RoleOperationCommand = ManageLearningPlatformRoleCommand | RevokeLearningPlatformRoleCommand;

type RoleAssignment = { readonly role: string; readonly revision: number };

type RoleAuditEvent = {
  readonly actorUserId: string | null;
  readonly action: string;
  readonly targetKind: string;
  readonly targetId: string;
  readonly reason: string;
  readonly details: unknown;
};

function requestedRoleOf(command: RoleOperationCommand): LearningPlatformRole | null {
  return 'role' in command ? command.role : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isRoleAuditResult(value: unknown): value is ManagedLearningPlatformRole {
  if (!isRecord(value)) return false;
  return [
    value.role === null || isLearningPlatformRole(value.role),
    value.revision === null || Number.isInteger(value.revision),
    typeof value.changed === 'boolean',
  ].every(Boolean);
}

function isSameOperation(event: RoleAuditEvent, command: RoleOperationCommand): boolean {
  const acceptedActions = 'role' in command ? CHANGE_ACTIONS : REVOKE_ACTIONS;
  return [
    acceptedActions.includes(event.action),
    event.actorUserId === command.actorUserId,
    event.targetKind === LEARNING_PLATFORM_AUDIT.TARGET_KIND.USER,
    event.targetId === command.targetUserId,
    event.reason === command.reason,
  ].every(Boolean);
}

// A reused idempotency key replays the recorded result only for the identical operation.
function replayedResult(
  event: RoleAuditEvent,
  command: RoleOperationCommand,
): ManagedLearningPlatformRole {
  if (!isSameOperation(event, command)) {
    throw new ConflictException(LEARNING_ERRORS.PLATFORM_ROLE_IDEMPOTENCY_KEY_REUSED);
  }
  const details = event.details;
  if (!isRecord(details)) {
    throw new ConflictException(LEARNING_ERRORS.INVALID_RECORDED_PLATFORM_ROLE_OPERATION);
  }
  const matchesRecord = [
    details.idempotencyKey === command.idempotencyKey,
    details.previousRevision === command.expectedRevision,
  ].every(Boolean);
  if (!matchesRecord || !isRoleAuditResult(details.result)) {
    throw new ConflictException(LEARNING_ERRORS.INVALID_RECORDED_PLATFORM_ROLE_OPERATION);
  }
  if (details.requestedRole !== requestedRoleOf(command)) {
    throw new ConflictException(LEARNING_ERRORS.PLATFORM_ROLE_IDEMPOTENCY_KEY_REUSED);
  }
  return details.result;
}

function assertExpectedRevision(
  current: RoleAssignment | null,
  expectedRevision: number | null,
): void {
  if ((current?.revision ?? null) !== expectedRevision) {
    throw new ConflictException(LEARNING_ERRORS.PLATFORM_ROLE_REVISION_CONFLICT);
  }
}

function demotesAdministrator(current: RoleAssignment | null, role: LearningPlatformRole | null) {
  const { PLATFORM_ADMIN } = LEARNING_PLATFORM_ROLE;
  return current?.role === PLATFORM_ADMIN && role !== PLATFORM_ADMIN;
}

export class PrismaLearningPlatformRoleManagementRepository implements LearningPlatformRoleManagementRepositoryPort {
  constructor(private readonly prisma: PrismaClient) {}

  async findRoleOfUser(userId: string): Promise<MyLearningPlatformRole> {
    const assignment = await this.prisma.platformRoleAssignment.findUnique({
      where: { userId },
      select: { role: true },
    });
    if (assignment === null) return { role: null };
    if (!isLearningPlatformRole(assignment.role)) {
      throw new InternalErrorException(LEARNING_ERRORS.UNKNOWN_STORED_PLATFORM_ROLE);
    }
    return { role: assignment.role };
  }

  async listAssignments(
    command: ListLearningPlatformRoleAssignmentsCommand,
  ): Promise<LearningPlatformRoleAssignmentPage> {
    const { actorUserId, first, afterUserId } = command;
    return this.prisma.$transaction(async (transaction) => {
      await lockLearningPlatformRoles(transaction);
      await this.assertAdministrator(transaction, actorUserId);
      const rows = await transaction.platformRoleAssignment.findMany({
        where: afterUserId === null ? {} : { userId: { gt: afterUserId } },
        orderBy: { userId: 'asc' },
        take: first + 1,
        select: { userId: true, role: true, revision: true },
      });
      const assignments = rows.slice(0, first).map(({ userId, role, revision }) => {
        if (!isLearningPlatformRole(role)) {
          throw new InternalErrorException(LEARNING_ERRORS.UNKNOWN_STORED_PLATFORM_ROLE);
        }
        return { userId, role, revision };
      });
      return {
        assignments,
        endCursor: assignments.at(-1)?.userId ?? null,
        hasNextPage: rows.length > first,
      };
    });
  }

  async listAuditEvents(
    command: ListLearningPlatformAuditEventsCommand,
  ): Promise<LearningPlatformAuditEventPage> {
    const { actorUserId, first, afterCursor } = command;
    const cursor = afterCursor === null ? null : decodeLearningPlatformAuditCursor(afterCursor);
    return this.prisma.$transaction(async (transaction) => {
      await lockLearningPlatformRoles(transaction);
      await this.assertAdministrator(transaction, actorUserId);
      const rows = await transaction.platformAuditEvent.findMany({
        where: { expiresAt: { gt: new Date() }, ...auditEventsAfter(cursor) },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take: first + 1,
        select: {
          id: true,
          actorKey: true,
          action: true,
          targetKind: true,
          targetId: true,
          reason: true,
          occurredAt: true,
          expiresAt: true,
        },
      });
      const events = rows.slice(0, first);
      const lastEvent = events.at(-1);
      return {
        events,
        endCursor: lastEvent ? encodeLearningPlatformAuditCursor(lastEvent) : null,
        hasNextPage: rows.length > first,
      };
    });
  }

  async changeRole(
    command: ManageLearningPlatformRoleCommand,
  ): Promise<ManagedLearningPlatformRole> {
    return this.prisma.$transaction(async (transaction) => {
      const replay = await this.beginOperation(transaction, command);
      if (replay) return replay;

      const current = await this.findAssignment(transaction, command.targetUserId);
      assertExpectedRevision(current, command.expectedRevision);
      const occurredAt = new Date();

      if (current?.role === command.role) {
        const result = { role: command.role, revision: current.revision, changed: false };
        await this.writeAudit(transaction, {
          command,
          action: ACTION.PLATFORM_ROLE_UNCHANGED,
          previous: current,
          result,
          occurredAt,
        });
        return result;
      }
      if (demotesAdministrator(current, command.role)) {
        await assertAnotherPlatformAdminExists(transaction, command.targetUserId);
      }

      const revision = await this.saveAssignment(transaction, command, current, occurredAt);
      const result = { role: command.role, revision, changed: true };
      await this.writeAudit(transaction, {
        command,
        action: current === null ? ACTION.PLATFORM_ROLE_ASSIGNED : ACTION.PLATFORM_ROLE_CHANGED,
        previous: current,
        result,
        occurredAt,
      });
      return result;
    });
  }

  async revokeRole(
    command: RevokeLearningPlatformRoleCommand,
  ): Promise<ManagedLearningPlatformRole> {
    return this.prisma.$transaction(async (transaction) => {
      const replay = await this.beginOperation(transaction, command);
      if (replay) return replay;

      const current = await this.findAssignment(transaction, command.targetUserId);
      if (current === null || current.revision !== command.expectedRevision) {
        throw new ConflictException(LEARNING_ERRORS.PLATFORM_ROLE_REVISION_CONFLICT);
      }
      if (demotesAdministrator(current, null)) {
        await assertAnotherPlatformAdminExists(transaction, command.targetUserId);
      }

      const result = { role: null, revision: null, changed: true };
      await transaction.platformRoleAssignment.delete({ where: { userId: command.targetUserId } });
      await this.writeAudit(transaction, {
        command,
        action: ACTION.PLATFORM_ROLE_REVOKED,
        previous: current,
        result,
        occurredAt: new Date(),
      });
      return result;
    });
  }

  // Locks role management, authorizes the actor, then replays a recorded operation if any.
  private async beginOperation(
    transaction: Prisma.TransactionClient,
    command: RoleOperationCommand,
  ): Promise<ManagedLearningPlatformRole | null> {
    await lockLearningPlatformRoles(transaction);
    await this.assertAdministrator(transaction, command.actorUserId);
    const previousEvent = await this.findIdempotentEvent(transaction, command.idempotencyKey);
    if (previousEvent) return replayedResult(previousEvent, command);

    await this.assertTargetExists(transaction, command.targetUserId);
    return null;
  }

  private async saveAssignment(
    transaction: Prisma.TransactionClient,
    command: ManageLearningPlatformRoleCommand,
    current: RoleAssignment | null,
    occurredAt: Date,
  ): Promise<number> {
    if (current === null) {
      const revision = LEARNING_PLATFORM_ROLE_CHANGE.INITIAL_REVISION;
      await transaction.platformRoleAssignment.create({
        data: {
          userId: command.targetUserId,
          role: command.role,
          assignedByUserId: command.actorUserId,
          revision,
        },
      });
      return revision;
    }

    const revision = current.revision + 1;
    await transaction.platformRoleAssignment.update({
      where: { userId: command.targetUserId },
      data: {
        role: command.role,
        assignedByUserId: command.actorUserId,
        assignedAt: occurredAt,
        revision,
      },
    });
    return revision;
  }

  private findAssignment(
    transaction: Prisma.TransactionClient,
    userId: string,
  ): Promise<RoleAssignment | null> {
    return transaction.platformRoleAssignment.findUnique({
      where: { userId },
      select: { role: true, revision: true },
    });
  }

  private findIdempotentEvent(
    transaction: Prisma.TransactionClient,
    idempotencyKey: string,
  ): Promise<RoleAuditEvent | null> {
    return transaction.platformAuditEvent.findFirst({
      where: {
        action: { in: ROLE_OPERATION_ACTIONS },
        details: { path: ['idempotencyKey'], equals: idempotencyKey },
      },
      select: {
        actorUserId: true,
        action: true,
        targetKind: true,
        targetId: true,
        reason: true,
        details: true,
      },
    });
  }

  private async assertAdministrator(
    transaction: Prisma.TransactionClient,
    actorUserId: string,
  ): Promise<void> {
    const actorRole = await transaction.platformRoleAssignment.findUnique({
      where: { userId: actorUserId },
      select: { role: true },
    });
    if (actorRole?.role !== LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN) {
      throw new ForbiddenException(LEARNING_ERRORS.PLATFORM_ADMIN_REQUIRED);
    }
  }

  private async assertTargetExists(
    transaction: Prisma.TransactionClient,
    targetUserId: string,
  ): Promise<void> {
    const target = await transaction.user.findUnique({
      where: { id: targetUserId, deletedAt: null },
      select: { id: true },
    });
    if (target === null) {
      throw new NotFoundException(LEARNING_ERRORS.PLATFORM_ROLE_TARGET_NOT_FOUND);
    }
  }

  private async writeAudit(
    transaction: Prisma.TransactionClient,
    input: {
      readonly command: RoleOperationCommand;
      readonly action: LearningPlatformAuditAction;
      readonly previous: RoleAssignment | null;
      readonly result: ManagedLearningPlatformRole;
      readonly occurredAt: Date;
    },
  ): Promise<void> {
    const { command, previous, result, occurredAt } = input;
    await transaction.platformAuditEvent.create({
      data: {
        actorUserId: command.actorUserId,
        actorKey: learningPlatformUserActorKey(command.actorUserId),
        action: input.action,
        targetKind: LEARNING_PLATFORM_AUDIT.TARGET_KIND.USER,
        targetId: command.targetUserId,
        reason: command.reason,
        requestId: command.requestId,
        occurredAt,
        expiresAt: addYears(occurredAt, LEARNING_PLATFORM_AUDIT.RETENTION_YEARS),
        details: {
          idempotencyKey: command.idempotencyKey,
          requestedRole: requestedRoleOf(command),
          previousRole: previous?.role ?? null,
          previousRevision: previous?.revision ?? null,
          result: { role: result.role, revision: result.revision, changed: result.changed },
        } satisfies Prisma.InputJsonObject,
      },
    });
  }
}
