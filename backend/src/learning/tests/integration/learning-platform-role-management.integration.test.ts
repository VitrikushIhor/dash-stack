import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { PrismaLearningPlatformBootstrapRepository } from '../../infrastructure/persistence/prisma-learning-platform-bootstrap.repository';
import { PrismaLearningPlatformRoleManagementRepository } from '../../infrastructure/persistence/prisma-learning-platform-role-management.repository';
import { ForbiddenException } from '../../../common/exceptions/domain.exception';

const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
if (!databaseUrl)
  throw new Error('LEARNING_TEST_DATABASE_URL is required; no application database fallback');
const target = new URL(databaseUrl);
if (
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  target.pathname !== '/learning_foundation_test'
) {
  throw new Error(
    'Repository tests require the dedicated loopback learning_foundation_test database',
  );
}

describe('Learning platform role management PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let bootstrap: PrismaLearningPlatformBootstrapRepository;
  let repository: PrismaLearningPlatformRoleManagementRepository;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    bootstrap = new PrismaLearningPlatformBootstrapRepository(prisma);
    repository = new PrismaLearningPlatformRoleManagementRepository(prisma);
  }, 60_000);

  beforeEach(async () => {
    await prisma.platformAuditEvent.deleteMany();
    await prisma.platformRoleAssignment.deleteMany();
    await prisma.platformBootstrap.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await database?.close();
  });

  async function createAccount(): Promise<string> {
    const id = randomUUID();
    await prisma.user.create({ data: { id, email: `${id}@example.test` } });
    return id;
  }

  async function createFirstAdmin(): Promise<string> {
    const userId = await createAccount();
    await bootstrap.bootstrapFirstPlatformAdmin(userId, 'Approved initial administrator');
    return userId;
  }

  it('should_assign_a_role_and_write_its_audit_in_the_same_transaction', async () => {
    const actorUserId = await createFirstAdmin();
    const targetUserId = await createAccount();
    const command = {
      actorUserId,
      targetUserId,
      role: 'MODERATOR' as const,
      expectedRevision: null,
      reason: 'Approved moderator appointment',
      idempotencyKey: randomUUID(),
      requestId: randomUUID(),
    };

    await expect(repository.changeRole(command)).resolves.toEqual({
      role: 'MODERATOR',
      revision: 0,
      changed: true,
    });
    await expect(
      prisma.platformRoleAssignment.findUniqueOrThrow({ where: { userId: targetUserId } }),
    ).resolves.toMatchObject({ role: 'MODERATOR', assignedByUserId: actorUserId, revision: 0 });
    await expect(
      prisma.platformAuditEvent.findFirstOrThrow({ where: { targetId: targetUserId } }),
    ).resolves.toMatchObject({
      actorUserId,
      action: 'PLATFORM_ROLE_ASSIGNED',
      reason: command.reason,
      details: { idempotencyKey: command.idempotencyKey, requestedRole: 'MODERATOR' },
    });
  });

  it('should_replay_an_idempotent_change_without_creating_a_second_audit', async () => {
    const actorUserId = await createFirstAdmin();
    const targetUserId = await createAccount();
    const command = {
      actorUserId,
      targetUserId,
      role: 'SENIOR_MODERATOR' as const,
      expectedRevision: null,
      reason: 'Approved senior moderator appointment',
      idempotencyKey: randomUUID(),
      requestId: randomUUID(),
    };
    await repository.changeRole(command);

    await expect(repository.changeRole({ ...command, requestId: randomUUID() })).resolves.toEqual({
      role: 'SENIOR_MODERATOR',
      revision: 0,
      changed: true,
    });
    await expect(
      prisma.platformRoleAssignment.count({ where: { userId: targetUserId } }),
    ).resolves.toBe(1);
    await expect(
      prisma.platformAuditEvent.count({ where: { targetId: targetUserId } }),
    ).resolves.toBe(1);
  });

  it('should_reject_reusing_an_idempotency_key_for_a_different_change', async () => {
    const actorUserId = await createFirstAdmin();
    const targetUserId = await createAccount();
    const command = {
      actorUserId,
      targetUserId,
      role: 'MODERATOR' as const,
      expectedRevision: null,
      reason: 'Approved moderator appointment',
      idempotencyKey: randomUUID(),
      requestId: randomUUID(),
    };
    await repository.changeRole(command);

    await expect(repository.changeRole({ ...command, role: 'SENIOR_MODERATOR' })).rejects.toThrow(
      'Idempotency key was already used',
    );
    await expect(
      prisma.platformRoleAssignment.findUniqueOrThrow({ where: { userId: targetUserId } }),
    ).resolves.toMatchObject({ role: 'MODERATOR', revision: 0 });
    await expect(
      prisma.platformAuditEvent.count({ where: { targetId: targetUserId } }),
    ).resolves.toBe(1);
  });

  it('should_revoke_a_role_and_preserve_the_audit_record', async () => {
    const actorUserId = await createFirstAdmin();
    const targetUserId = await createAccount();
    await repository.changeRole({
      actorUserId,
      targetUserId,
      role: 'MODERATOR',
      expectedRevision: null,
      reason: 'Approved moderator appointment',
      idempotencyKey: randomUUID(),
      requestId: randomUUID(),
    });

    await expect(
      repository.revokeRole({
        actorUserId,
        targetUserId,
        expectedRevision: 0,
        reason: 'Role no longer required',
        idempotencyKey: randomUUID(),
        requestId: randomUUID(),
      }),
    ).resolves.toEqual({ role: null, revision: null, changed: true });
    await expect(
      prisma.platformRoleAssignment.findUnique({ where: { userId: targetUserId } }),
    ).resolves.toBeNull();
    await expect(
      prisma.platformAuditEvent.count({ where: { targetId: targetUserId } }),
    ).resolves.toBe(2);
  });

  it('should_keep_one_administrator_when_two_concurrent_revocations_race', async () => {
    const firstAdmin = await createFirstAdmin();
    const secondAdmin = await createAccount();
    await repository.changeRole({
      actorUserId: firstAdmin,
      targetUserId: secondAdmin,
      role: 'PLATFORM_ADMIN',
      expectedRevision: null,
      reason: 'Approved second administrator',
      idempotencyKey: randomUUID(),
      requestId: randomUUID(),
    });

    const attempts = await Promise.allSettled([
      repository.revokeRole({
        actorUserId: firstAdmin,
        targetUserId: secondAdmin,
        expectedRevision: 0,
        reason: 'Administrator rotation',
        idempotencyKey: randomUUID(),
        requestId: randomUUID(),
      }),
      repository.revokeRole({
        actorUserId: secondAdmin,
        targetUserId: firstAdmin,
        expectedRevision: 0,
        reason: 'Administrator rotation',
        idempotencyKey: randomUUID(),
        requestId: randomUUID(),
      }),
    ]);

    expect(attempts.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(1);
    await expect(
      prisma.platformRoleAssignment.count({ where: { role: 'PLATFORM_ADMIN' } }),
    ).resolves.toBe(1);
  });

  it('should_return_only_unexpired_audit_events_in_stable_pages_to_an_admin', async () => {
    const actorUserId = await createFirstAdmin();
    await prisma.platformAuditEvent.deleteMany();
    const now = Date.now();
    await prisma.platformAuditEvent.createMany({
      data: [
        {
          id: 'audit-older',
          actorUserId,
          actorKey: `user:${actorUserId}`,
          action: 'AUDIT_PAGE_OLDER',
          targetKind: 'USER',
          targetId: 'target-older',
          reason: 'Audit pagination integration fixture',
          requestId: randomUUID(),
          occurredAt: new Date(now - 2_000),
          expiresAt: new Date(now + 60_000),
          details: {},
        },
        {
          id: 'audit-tie-a',
          actorUserId,
          actorKey: `user:${actorUserId}`,
          action: 'AUDIT_PAGE_NEWER',
          targetKind: 'USER',
          targetId: 'target-newer',
          reason: 'Audit pagination integration fixture',
          requestId: randomUUID(),
          occurredAt: new Date(now - 1_000),
          expiresAt: new Date(now + 60_000),
          details: {},
        },
        {
          id: 'audit-tie-z',
          actorUserId,
          actorKey: `user:${actorUserId}`,
          action: 'AUDIT_PAGE_NEWER',
          targetKind: 'USER',
          targetId: 'target-newer',
          reason: 'Audit pagination integration fixture',
          requestId: randomUUID(),
          occurredAt: new Date(now - 1_000),
          expiresAt: new Date(now + 60_000),
          details: {},
        },
        {
          id: 'audit-expired',
          actorUserId,
          actorKey: `user:${actorUserId}`,
          action: 'AUDIT_PAGE_EXPIRED',
          targetKind: 'USER',
          targetId: 'target-expired',
          reason: 'Expired audit integration fixture',
          requestId: randomUUID(),
          occurredAt: new Date(now),
          expiresAt: new Date(now - 1_000),
          details: {},
        },
      ],
    });

    const firstPage = await repository.listAuditEvents(actorUserId, 1, null);
    expect(firstPage.events.map(({ id }) => id)).toEqual(['audit-tie-z']);
    expect(firstPage.hasNextPage).toBe(true);
    expect(firstPage.events[0]?.actorKey).toBe(`user:${actorUserId}`);

    const secondPage = await repository.listAuditEvents(actorUserId, 1, firstPage.endCursor);
    expect(secondPage.events.map(({ id }) => id)).toEqual(['audit-tie-a']);
    expect(secondPage.hasNextPage).toBe(true);

    const thirdPage = await repository.listAuditEvents(actorUserId, 1, secondPage.endCursor);
    expect(thirdPage.events.map(({ id }) => id)).toEqual(['audit-older']);
    expect(thirdPage.hasNextPage).toBe(false);
  });

  it('should_deny_a_non_admin_from_reading_platform_audit_events', async () => {
    const ordinaryUser = await createAccount();

    await expect(repository.listAuditEvents(ordinaryUser, 20, null)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
