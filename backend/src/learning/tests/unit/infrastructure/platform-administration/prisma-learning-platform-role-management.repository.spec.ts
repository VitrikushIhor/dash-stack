import type { PrismaClient } from '@prisma/client';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '../../../../../common/exceptions/domain.exception';
import type {
  ManageLearningPlatformRoleCommand,
  RevokeLearningPlatformRoleCommand,
} from '../../../../application/commands/platform-administration/manage-learning-platform-role.command';
import { PrismaLearningPlatformRoleManagementRepository } from '../../../../infrastructure/persistence/platform-administration/prisma-learning-platform-role-management.repository';

interface TransactionDouble {
  $executeRaw: jest.Mock<Promise<number>, []>;
  user: { findUnique: jest.Mock<Promise<{ id: string } | null>, [unknown]> };
  platformRoleAssignment: {
    findUnique: jest.Mock<
      Promise<{ userId: string; role: string; revision: number } | null>,
      [unknown]
    >;
    count: jest.Mock<Promise<number>, [unknown]>;
    create: jest.Mock<Promise<{ role: string; revision: number }>, [unknown]>;
    update: jest.Mock<Promise<{ role: string; revision: number }>, [unknown]>;
    delete: jest.Mock<Promise<unknown>, [unknown]>;
    findMany: jest.Mock<Promise<{ userId: string; role: string; revision: number }[]>, [unknown]>;
  };
  platformAuditEvent: {
    findUnique: jest.Mock<Promise<{ id: string; occurredAt: Date } | null>, [unknown]>;
    findMany: jest.Mock<
      Promise<
        {
          id: string;
          actorKey: string;
          action: string;
          targetKind: string;
          targetId: string;
          reason: string;
          occurredAt: Date;
          expiresAt: Date;
          details: unknown;
        }[]
      >,
      [unknown]
    >;
    findFirst: jest.Mock<
      Promise<{
        actorUserId: string | null;
        action: string;
        targetKind: string;
        targetId: string;
        reason: string;
        details: unknown;
      } | null>,
      [unknown]
    >;
    create: jest.Mock<Promise<unknown>, [unknown]>;
  };
}

const changeCommand: ManageLearningPlatformRoleCommand = {
  actorUserId: 'admin-1',
  targetUserId: 'user-2',
  role: 'MODERATOR',
  expectedRevision: null,
  reason: 'Approved moderator appointment',
  idempotencyKey: 'fa323cf9-c5bb-4386-9887-2b1a9f39381e',
  requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
};

const revokeCommand: RevokeLearningPlatformRoleCommand = {
  actorUserId: 'admin-1',
  targetUserId: 'user-2',
  expectedRevision: 2,
  reason: 'Role no longer required',
  idempotencyKey: '56ba865b-7f31-4b16-a0f8-2dc29b9053f5',
  requestId: '2eead138-b2c7-42f5-8e61-c400373a5a30',
};

function queryUserId(value: unknown): string {
  if (typeof value !== 'object' || value === null || !('where' in value)) {
    throw new Error('Expected a Prisma user role lookup');
  }
  const where = value.where;
  if (
    typeof where !== 'object' ||
    where === null ||
    !('userId' in where) ||
    typeof where.userId !== 'string'
  ) {
    throw new Error('Expected a user ID in Prisma role lookup');
  }
  return where.userId;
}

describe('PrismaLearningPlatformRoleManagementRepository', () => {
  let transaction: TransactionDouble;
  let repository: PrismaLearningPlatformRoleManagementRepository;

  beforeEach(() => {
    transaction = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'user-2' }) },
      platformRoleAssignment: {
        findUnique: jest
          .fn()
          .mockImplementation(async (args: unknown) =>
            queryUserId(args) === 'admin-1'
              ? { userId: 'admin-1', role: 'PLATFORM_ADMIN', revision: 0 }
              : null,
          ),
        count: jest.fn().mockResolvedValue(1),
        create: jest.fn().mockResolvedValue({ role: 'MODERATOR', revision: 0 }),
        update: jest.fn().mockResolvedValue({ role: 'MODERATOR', revision: 3 }),
        delete: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([]),
      },
      platformAuditEvent: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
    };
    const prisma = {
      $transaction: jest.fn(async <T>(callback: (tx: TransactionDouble) => Promise<T>) =>
        callback(transaction),
      ),
      platformRoleAssignment: transaction.platformRoleAssignment,
    } as unknown as PrismaClient;
    repository = new PrismaLearningPlatformRoleManagementRepository(prisma);
  });

  it('should_reject_an_unknown_stored_role_when_reading_the_signed_in_users_role', async () => {
    transaction.platformRoleAssignment.findUnique.mockResolvedValue({
      userId: 'user-2',
      role: 'SUPER_USER',
      revision: 0,
    });

    await expect(repository.findRoleOfUser('user-2')).rejects.toBeInstanceOf(
      InternalErrorException,
    );
  });

  it('should_authorize_admin_and_write_role_change_and_audit_atomically', async () => {
    await expect(repository.changeRole(changeCommand)).resolves.toEqual({
      role: 'MODERATOR',
      revision: 0,
      changed: true,
    });

    expect(transaction.$executeRaw).toHaveBeenCalledTimes(1);
    expect(transaction.platformRoleAssignment.create).toHaveBeenCalledWith({
      data: { userId: 'user-2', role: 'MODERATOR', assignedByUserId: 'admin-1', revision: 0 },
    });
    expect(transaction.platformAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorUserId: 'admin-1',
        action: 'PLATFORM_ROLE_ASSIGNED',
        targetId: 'user-2',
        reason: changeCommand.reason,
        requestId: changeCommand.requestId,
        details: expect.objectContaining({
          idempotencyKey: changeCommand.idempotencyKey,
          result: expect.objectContaining({ role: 'MODERATOR' }),
        }),
      }),
    });
  });

  it('should_return_a_stable_bounded_role_assignment_page_to_an_admin', async () => {
    transaction.platformRoleAssignment.findMany.mockResolvedValue([
      { userId: 'user-a', role: 'MODERATOR', revision: 2 },
      { userId: 'user-b', role: 'SENIOR_MODERATOR', revision: 0 },
      { userId: 'user-c', role: 'PLATFORM_ADMIN', revision: 1 },
    ]);

    await expect(
      repository.listAssignments({ actorUserId: 'admin-1', first: 2, afterUserId: 'user-0' }),
    ).resolves.toEqual({
      assignments: [
        { userId: 'user-a', role: 'MODERATOR', revision: 2 },
        { userId: 'user-b', role: 'SENIOR_MODERATOR', revision: 0 },
      ],
      endCursor: 'user-b',
      hasNextPage: true,
    });
    expect(transaction.$executeRaw).toHaveBeenCalledTimes(1);
    expect(transaction.platformRoleAssignment.findMany).toHaveBeenCalledWith({
      where: { userId: { gt: 'user-0' } },
      orderBy: { userId: 'asc' },
      take: 3,
      select: { userId: true, role: true, revision: true },
    });
  });

  it('should_return_a_bounded_unexpired_audit_page_only_to_platform_admins', async () => {
    const occurredAt = new Date('2026-12-09T10:00:00.000Z');
    const expiresAt = new Date('2027-12-09T10:00:00.000Z');
    transaction.platformAuditEvent.findMany.mockResolvedValue([
      {
        id: 'event-1',
        actorKey: 'user:deleted-account-key',
        action: 'PLATFORM_ROLE_ASSIGNED',
        targetKind: 'USER',
        targetId: 'user-2',
        reason: 'Approved moderator appointment',
        occurredAt,
        expiresAt,
        details: { idempotencyKey: 'key-1' },
      },
    ]);

    await expect(
      repository.listAuditEvents({ actorUserId: 'admin-1', first: 20, afterCursor: null }),
    ).resolves.toEqual({
      events: [
        {
          id: 'event-1',
          actorKey: 'user:deleted-account-key',
          action: 'PLATFORM_ROLE_ASSIGNED',
          targetKind: 'USER',
          targetId: 'user-2',
          reason: 'Approved moderator appointment',
          occurredAt,
          expiresAt,
          caseId: null,
        },
      ],
      endCursor: Buffer.from(
        JSON.stringify({ id: 'event-1', occurredAt: occurredAt.toISOString() }),
      ).toString('base64url'),
      hasNextPage: false,
    });
    expect(transaction.$executeRaw).toHaveBeenCalledTimes(1);
    expect(transaction.platformAuditEvent.findMany).toHaveBeenCalledWith({
      where: { expiresAt: { gt: expect.any(Date) } },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: 21,
      select: {
        id: true,
        actorKey: true,
        action: true,
        targetKind: true,
        targetId: true,
        reason: true,
        occurredAt: true,
        expiresAt: true,
        details: true,
      },
    });
  });

  it('should_reject_a_non_admin_before_reading_audit_events', async () => {
    transaction.platformRoleAssignment.findUnique.mockImplementation(async (args: unknown) =>
      queryUserId(args) === 'admin-1'
        ? { userId: 'admin-1', role: 'MODERATOR', revision: 0 }
        : null,
    );

    await expect(
      repository.listAuditEvents({ actorUserId: 'admin-1', first: 20, afterCursor: null }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.platformAuditEvent.findMany).not.toHaveBeenCalled();
  });

  it('should_continue_keyset_pagination_after_the_cursor_row_has_been_cleaned_up', async () => {
    const cursorDate = new Date('2026-12-09T10:00:00.000Z');
    const afterCursor = Buffer.from(
      JSON.stringify({ id: 'removed-event', occurredAt: cursorDate.toISOString() }),
    ).toString('base64url');

    await repository.listAuditEvents({
      actorUserId: 'admin-1',
      first: 10,
      afterCursor: afterCursor,
    });

    expect(transaction.platformAuditEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          expiresAt: { gt: expect.any(Date) },
          OR: [
            { occurredAt: { lt: cursorDate } },
            { occurredAt: cursorDate, id: { lt: 'removed-event' } },
          ],
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take: 11,
      }),
    );
  });

  it('should_reject_a_malformed_audit_cursor_before_querying_events', async () => {
    await expect(
      repository.listAuditEvents({
        actorUserId: 'admin-1',
        first: 10,
        afterCursor: 'not-a-cursor',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction.platformAuditEvent.findMany).not.toHaveBeenCalled();
  });

  it('should_deny_a_non_admin_before_any_role_change', async () => {
    transaction.platformRoleAssignment.findUnique.mockImplementation(async (args: unknown) =>
      queryUserId(args) === 'admin-1'
        ? { userId: 'admin-1', role: 'MODERATOR', revision: 0 }
        : null,
    );

    await expect(repository.changeRole(changeCommand)).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.platformRoleAssignment.create).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_protect_the_last_platform_admin_when_changing_its_role', async () => {
    transaction.platformRoleAssignment.findUnique.mockImplementation(async (args: unknown) =>
      queryUserId(args) === 'admin-1'
        ? { userId: 'admin-1', role: 'PLATFORM_ADMIN', revision: 4 }
        : { userId: 'user-2', role: 'PLATFORM_ADMIN', revision: 0 },
    );
    transaction.platformRoleAssignment.count.mockResolvedValue(0);
    const command = { ...changeCommand, targetUserId: 'admin-1', expectedRevision: 4 };

    await expect(repository.changeRole(command)).rejects.toBeInstanceOf(ConflictException);
    expect(transaction.platformRoleAssignment.update).not.toHaveBeenCalled();
  });

  it('should_reject_stale_role_revisions', async () => {
    transaction.platformRoleAssignment.findUnique.mockImplementation(async (args: unknown) =>
      queryUserId(args) === 'admin-1'
        ? { userId: 'admin-1', role: 'PLATFORM_ADMIN', revision: 0 }
        : { userId: 'user-2', role: 'SENIOR_MODERATOR', revision: 2 },
    );

    await expect(
      repository.changeRole({ ...changeCommand, expectedRevision: 1 }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transaction.platformRoleAssignment.update).not.toHaveBeenCalled();
  });

  it('should_increment_the_revision_when_replacing_an_existing_role', async () => {
    transaction.platformRoleAssignment.findUnique.mockImplementation(async (args: unknown) =>
      queryUserId(args) === 'admin-1'
        ? { userId: 'admin-1', role: 'PLATFORM_ADMIN', revision: 0 }
        : { userId: 'user-2', role: 'MODERATOR', revision: 2 },
    );

    await expect(
      repository.changeRole({ ...changeCommand, role: 'SENIOR_MODERATOR', expectedRevision: 2 }),
    ).resolves.toEqual({ role: 'SENIOR_MODERATOR', revision: 3, changed: true });
    expect(transaction.platformRoleAssignment.update).toHaveBeenCalledWith({
      where: { userId: 'user-2' },
      data: expect.objectContaining({
        role: 'SENIOR_MODERATOR',
        assignedByUserId: 'admin-1',
        revision: 3,
      }),
    });
  });

  it('should_reject_a_missing_or_deleted_target_account', async () => {
    transaction.user.findUnique.mockResolvedValue(null);

    await expect(repository.changeRole(changeCommand)).rejects.toBeInstanceOf(NotFoundException);
    expect(transaction.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'user-2', deletedAt: null },
      select: { id: true },
    });
    expect(transaction.platformRoleAssignment.create).not.toHaveBeenCalled();
  });

  it('should_revoke_a_non_last_admin_role_with_a_revisioned_audit', async () => {
    transaction.platformRoleAssignment.findUnique.mockImplementation(async (args: unknown) =>
      queryUserId(args) === 'admin-1'
        ? { userId: 'admin-1', role: 'PLATFORM_ADMIN', revision: 0 }
        : { userId: 'user-2', role: 'MODERATOR', revision: 2 },
    );

    await expect(repository.revokeRole(revokeCommand)).resolves.toEqual({
      role: null,
      revision: null,
      changed: true,
    });
    expect(transaction.platformRoleAssignment.delete).toHaveBeenCalledWith({
      where: { userId: 'user-2' },
    });
    expect(transaction.platformAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'PLATFORM_ROLE_REVOKED', targetId: 'user-2' }),
    });
  });

  it('should_reject_revoking_the_last_platform_administrator', async () => {
    transaction.platformRoleAssignment.findUnique.mockImplementation(async (args: unknown) =>
      queryUserId(args) === 'admin-1'
        ? { userId: 'admin-1', role: 'PLATFORM_ADMIN', revision: 0 }
        : { userId: 'user-2', role: 'PLATFORM_ADMIN', revision: 2 },
    );
    transaction.platformRoleAssignment.count.mockResolvedValue(0);

    await expect(
      repository.revokeRole({ ...revokeCommand, targetUserId: 'user-2' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transaction.platformRoleAssignment.delete).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_replay_the_recorded_role_change_without_writing_twice', async () => {
    transaction.platformAuditEvent.findFirst.mockResolvedValue({
      actorUserId: 'admin-1',
      action: 'PLATFORM_ROLE_ASSIGNED',
      targetKind: 'USER',
      targetId: 'user-2',
      reason: changeCommand.reason,
      details: {
        idempotencyKey: changeCommand.idempotencyKey,
        requestedRole: 'MODERATOR',
        previousRevision: null,
        result: { role: 'MODERATOR', revision: 0, changed: true },
      },
    });

    await expect(repository.changeRole(changeCommand)).resolves.toEqual({
      role: 'MODERATOR',
      revision: 0,
      changed: true,
    });
    expect(transaction.platformRoleAssignment.create).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_not_allow_a_revoked_administrator_to_read_a_replay_result', async () => {
    transaction.platformRoleAssignment.findUnique.mockResolvedValue(null);
    transaction.platformAuditEvent.findFirst.mockResolvedValue({
      actorUserId: 'admin-1',
      action: 'PLATFORM_ROLE_ASSIGNED',
      targetKind: 'USER',
      targetId: 'user-2',
      reason: changeCommand.reason,
      details: {
        idempotencyKey: changeCommand.idempotencyKey,
        requestedRole: 'MODERATOR',
        previousRevision: null,
        result: { role: 'MODERATOR', revision: 0, changed: true },
      },
    });

    await expect(repository.changeRole(changeCommand)).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.platformAuditEvent.findFirst).not.toHaveBeenCalled();
  });
});
