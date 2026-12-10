import { Prisma, PrismaClient } from '@prisma/client';
import { addYears } from 'date-fns';
import { z } from 'zod';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import {
  LEARNING_PLATFORM_ROLES,
  type LearningPlatformRole,
  type LearningPlatformAuditEventPage,
  type LearningPlatformRoleAssignmentPage,
  type LearningPlatformRoleManagementRepositoryPort,
  type ManageLearningPlatformRoleCommand,
  type ManagedLearningPlatformRole,
  type RevokeLearningPlatformRoleCommand,
} from '../../application/ports/learning-platform-role-management.repository.port';
import { LEARNING_PLATFORM_ROLE_LOCK_KEY } from './learning-platform-role-lock';

const ROLE_CHANGED_ACTIONS = [
  'PLATFORM_ROLE_ASSIGNED',
  'PLATFORM_ROLE_CHANGED',
  'PLATFORM_ROLE_UNCHANGED',
  'PLATFORM_ROLE_REVOKED',
] as const;

const auditCursorSchema = z
  .object({ id: z.string().min(1).max(128), occurredAt: z.string().datetime() })
  .strict();

function encodeAuditCursor(event: { readonly id: string; readonly occurredAt: Date }): string {
  return Buffer.from(
    JSON.stringify({ id: event.id, occurredAt: event.occurredAt.toISOString() }),
  ).toString('base64url');
}

function decodeAuditCursor(value: string): { readonly id: string; readonly occurredAt: Date } {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new BadRequestException('Invalid platform audit event cursor');
  }
  const decoded = Buffer.from(value, 'base64url').toString('utf8');
  if (Buffer.from(decoded, 'utf8').toString('base64url') !== value) {
    throw new BadRequestException('Invalid platform audit event cursor');
  }
  let payload: unknown;
  try {
    payload = JSON.parse(decoded) as unknown;
  } catch {
    throw new BadRequestException('Invalid platform audit event cursor');
  }
  const parsed = auditCursorSchema.safeParse(payload);
  if (!parsed.success) throw new BadRequestException('Invalid platform audit event cursor');
  return { id: parsed.data.id, occurredAt: new Date(parsed.data.occurredAt) };
}

function isLearningPlatformRole(value: string): value is LearningPlatformRole {
  return LEARNING_PLATFORM_ROLES.some((role) => role === value);
}

interface RoleAuditResult {
  readonly role: LearningPlatformRole | null;
  readonly revision: number | null;
  readonly changed: boolean;
}

interface RoleAuditEvent {
  readonly actorUserId: string | null;
  readonly action: string;
  readonly targetKind: string;
  readonly targetId: string;
  readonly reason: string;
  readonly details: unknown;
}

function isRoleAuditResult(value: unknown): value is RoleAuditResult {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  const validRole =
    record.role === null ||
    record.role === 'MODERATOR' ||
    record.role === 'SENIOR_MODERATOR' ||
    record.role === 'PLATFORM_ADMIN';
  return (
    validRole &&
    (record.revision === null ||
      (typeof record.revision === 'number' && Number.isInteger(record.revision))) &&
    typeof record.changed === 'boolean'
  );
}

function resultFromEvent(
  event: RoleAuditEvent,
  command: ManageLearningPlatformRoleCommand | RevokeLearningPlatformRoleCommand,
  expectedAction: string,
): RoleAuditResult {
  const validAction =
    expectedAction === 'PLATFORM_ROLE_REVOKED'
      ? event.action === expectedAction
      : event.action === 'PLATFORM_ROLE_ASSIGNED' ||
        event.action === 'PLATFORM_ROLE_CHANGED' ||
        event.action === 'PLATFORM_ROLE_UNCHANGED';
  if (
    !validAction ||
    event.actorUserId !== command.actorUserId ||
    event.targetKind !== 'USER' ||
    event.targetId !== command.targetUserId ||
    event.reason !== command.reason
  ) {
    throw new ConflictException(
      'Idempotency key was already used for a different platform role operation',
    );
  }
  const details = event.details;
  if (typeof details !== 'object' || details === null) {
    throw new ConflictException('Previously recorded platform role operation is invalid');
  }
  const record = details as Record<string, unknown>;
  if (
    record.idempotencyKey !== command.idempotencyKey ||
    record.previousRevision !== command.expectedRevision ||
    !isRoleAuditResult(record.result)
  ) {
    throw new ConflictException('Previously recorded platform role operation is invalid');
  }
  if (record.requestedRole !== ('role' in command ? command.role : null)) {
    throw new ConflictException(
      'Idempotency key was already used for a different platform role operation',
    );
  }
  return record.result;
}

export class PrismaLearningPlatformRoleManagementRepository implements LearningPlatformRoleManagementRepositoryPort {
  constructor(private readonly prisma: PrismaClient) {}

  async listAssignments(
    actorUserId: string,
    first: number,
    afterUserId: string | null,
  ): Promise<LearningPlatformRoleAssignmentPage> {
    return this.prisma.$transaction(async (transaction) => {
      await this.lockRoleManagement(transaction);
      await this.assertAdministrator(transaction, actorUserId);
      const rows = await transaction.platformRoleAssignment.findMany({
        where: afterUserId === null ? {} : { userId: { gt: afterUserId } },
        orderBy: { userId: 'asc' },
        take: first + 1,
        select: { userId: true, role: true, revision: true },
      });
      const hasNextPage = rows.length > first;
      const pageRows = rows.slice(0, first);
      const assignments = pageRows.map(({ userId, role, revision }) => {
        if (!isLearningPlatformRole(role)) {
          throw new InternalErrorException('Platform role assignment contains an unknown role');
        }
        return { userId, role, revision };
      });
      return {
        assignments,
        endCursor: assignments.at(-1)?.userId ?? null,
        hasNextPage,
      };
    });
  }

  async listAuditEvents(
    actorUserId: string,
    first: number,
    afterCursor: string | null,
  ): Promise<LearningPlatformAuditEventPage> {
    return this.prisma.$transaction(async (transaction) => {
      await this.lockRoleManagement(transaction);
      await this.assertAdministrator(transaction, actorUserId);

      const cursor = afterCursor === null ? null : decodeAuditCursor(afterCursor);

      const now = new Date();
      const rows = await transaction.platformAuditEvent.findMany({
        where: {
          expiresAt: { gt: now },
          ...(cursor === null
            ? {}
            : {
                OR: [
                  { occurredAt: { lt: cursor.occurredAt } },
                  { occurredAt: cursor.occurredAt, id: { lt: cursor.id } },
                ],
              }),
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take: first + 1,
        select: {
          id: true,
          actorUserId: true,
          action: true,
          targetKind: true,
          targetId: true,
          reason: true,
          occurredAt: true,
          expiresAt: true,
        },
      });
      const hasNextPage = rows.length > first;
      const events = rows.slice(0, first);
      const lastEvent = events.at(-1);
      return {
        events,
        endCursor: lastEvent ? encodeAuditCursor(lastEvent) : null,
        hasNextPage,
      };
    });
  }

  async changeRole(
    command: ManageLearningPlatformRoleCommand,
  ): Promise<ManagedLearningPlatformRole> {
    const action =
      command.expectedRevision === null ? 'PLATFORM_ROLE_ASSIGNED' : 'PLATFORM_ROLE_CHANGED';
    return this.prisma.$transaction(async (transaction) => {
      await this.lockRoleManagement(transaction);
      await this.assertAdministrator(transaction, command.actorUserId);
      const previousEvent = await this.findIdempotentEvent(transaction, command.idempotencyKey);
      if (previousEvent) return resultFromEvent(previousEvent, command, action);

      await this.assertTargetExists(transaction, command.targetUserId);
      const current = await transaction.platformRoleAssignment.findUnique({
        where: { userId: command.targetUserId },
        select: { role: true, revision: true },
      });
      this.assertExpectedRevision(current, command.expectedRevision);

      if (current?.role === command.role) {
        const occurredAt = new Date();
        const result = {
          role: command.role,
          revision: current.revision,
          changed: false,
        } satisfies RoleAuditResult;
        await this.writeAudit(transaction, {
          actorUserId: command.actorUserId,
          targetUserId: command.targetUserId,
          actorKey: `user:${command.actorUserId}`,
          action: 'PLATFORM_ROLE_UNCHANGED',
          reason: command.reason,
          requestId: command.requestId,
          occurredAt,
          idempotencyKey: command.idempotencyKey,
          requestedRole: command.role,
          previousRole: current.role,
          previousRevision: current.revision,
          result,
        });
        return result;
      }
      if (current?.role === 'PLATFORM_ADMIN' && command.role !== 'PLATFORM_ADMIN') {
        await this.assertAnotherAdministratorExists(transaction);
      }

      const occurredAt = new Date();
      const revision = current === null ? 0 : current.revision + 1;
      if (current === null) {
        await transaction.platformRoleAssignment.create({
          data: {
            userId: command.targetUserId,
            role: command.role,
            assignedByUserId: command.actorUserId,
            revision,
          },
        });
      } else {
        await transaction.platformRoleAssignment.update({
          where: { userId: command.targetUserId },
          data: {
            role: command.role,
            assignedByUserId: command.actorUserId,
            assignedAt: occurredAt,
            revision,
          },
        });
      }

      const result = { role: command.role, revision, changed: true } satisfies RoleAuditResult;
      await this.writeAudit(transaction, {
        actorUserId: command.actorUserId,
        targetUserId: command.targetUserId,
        actorKey: `user:${command.actorUserId}`,
        action: current === null ? 'PLATFORM_ROLE_ASSIGNED' : 'PLATFORM_ROLE_CHANGED',
        reason: command.reason,
        requestId: command.requestId,
        occurredAt,
        idempotencyKey: command.idempotencyKey,
        requestedRole: command.role,
        previousRole: current?.role ?? null,
        previousRevision: current?.revision ?? null,
        result,
      });
      return result;
    });
  }

  async revokeRole(
    command: RevokeLearningPlatformRoleCommand,
  ): Promise<ManagedLearningPlatformRole> {
    return this.prisma.$transaction(async (transaction) => {
      await this.lockRoleManagement(transaction);
      await this.assertAdministrator(transaction, command.actorUserId);
      const previousEvent = await this.findIdempotentEvent(transaction, command.idempotencyKey);
      if (previousEvent) return resultFromEvent(previousEvent, command, 'PLATFORM_ROLE_REVOKED');

      await this.assertTargetExists(transaction, command.targetUserId);
      const current = await transaction.platformRoleAssignment.findUnique({
        where: { userId: command.targetUserId },
        select: { role: true, revision: true },
      });
      if (current === null || current.revision !== command.expectedRevision) {
        throw new ConflictException('Platform role assignment changed; reload before retrying');
      }
      if (current.role === 'PLATFORM_ADMIN')
        await this.assertAnotherAdministratorExists(transaction);

      const occurredAt = new Date();
      const result = { role: null, revision: null, changed: true } satisfies RoleAuditResult;
      await transaction.platformRoleAssignment.delete({ where: { userId: command.targetUserId } });
      await this.writeAudit(transaction, {
        actorUserId: command.actorUserId,
        targetUserId: command.targetUserId,
        actorKey: `user:${command.actorUserId}`,
        action: 'PLATFORM_ROLE_REVOKED',
        reason: command.reason,
        requestId: command.requestId,
        occurredAt,
        idempotencyKey: command.idempotencyKey,
        requestedRole: null,
        previousRole: current.role,
        previousRevision: current.revision,
        result,
      });
      return result;
    });
  }

  private async lockRoleManagement(transaction: Prisma.TransactionClient): Promise<void> {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${LEARNING_PLATFORM_ROLE_LOCK_KEY}, 0))`;
  }

  private async findIdempotentEvent(
    transaction: Prisma.TransactionClient,
    idempotencyKey: string,
  ): Promise<RoleAuditEvent | null> {
    return transaction.platformAuditEvent.findFirst({
      where: {
        action: { in: [...ROLE_CHANGED_ACTIONS] },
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
    if (actorRole?.role !== 'PLATFORM_ADMIN')
      throw new ForbiddenException('Platform administrator role required');
  }

  private async assertTargetExists(
    transaction: Prisma.TransactionClient,
    targetUserId: string,
  ): Promise<void> {
    const target = await transaction.user.findFirst({
      where: { id: targetUserId, deletedAt: null },
      select: { id: true },
    });
    if (target === null) throw new NotFoundException('Target account not found');
  }

  private assertExpectedRevision(
    current: { readonly role: string; readonly revision: number } | null,
    expectedRevision: number | null,
  ): void {
    if (
      (current === null) !== (expectedRevision === null) ||
      (current !== null && current.revision !== expectedRevision)
    ) {
      throw new ConflictException('Platform role assignment changed; reload before retrying');
    }
  }

  private async assertAnotherAdministratorExists(
    transaction: Prisma.TransactionClient,
  ): Promise<void> {
    const administrators = await transaction.platformRoleAssignment.count({
      where: { role: 'PLATFORM_ADMIN' },
    });
    if (administrators <= 1)
      throw new ConflictException('The last platform administrator cannot be removed');
  }

  private async writeAudit(
    transaction: Prisma.TransactionClient,
    input: {
      readonly actorUserId: string;
      readonly targetUserId: string;
      readonly actorKey: string;
      readonly action: string;
      readonly reason: string;
      readonly requestId: string;
      readonly occurredAt: Date;
      readonly idempotencyKey: string;
      readonly requestedRole: LearningPlatformRole | null;
      readonly previousRole: string | null;
      readonly previousRevision: number | null;
      readonly result: RoleAuditResult;
    },
  ): Promise<void> {
    await transaction.platformAuditEvent.create({
      data: {
        actorUserId: input.actorUserId,
        actorKey: input.actorKey,
        action: input.action,
        targetKind: 'USER',
        targetId: input.targetUserId,
        reason: input.reason,
        requestId: input.requestId,
        occurredAt: input.occurredAt,
        expiresAt: addYears(input.occurredAt, 1),
        details: {
          idempotencyKey: input.idempotencyKey,
          requestedRole: input.requestedRole,
          previousRole: input.previousRole,
          previousRevision: input.previousRevision,
          result: {
            role: input.result.role,
            revision: input.result.revision,
            changed: input.result.changed,
          },
        } satisfies Prisma.InputJsonObject,
      },
    });
  }
}
