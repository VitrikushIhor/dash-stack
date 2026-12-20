import { randomUUID } from 'node:crypto';
import type { PrismaService } from 'nestjs-prisma';
import { PrismaLearningPlatformBootstrapRepository } from '../../infrastructure/persistence/platform-administration/prisma-learning-platform-bootstrap.repository';
import { PrismaLearningPlatformRoleManagementRepository } from '../../infrastructure/persistence/platform-administration/prisma-learning-platform-role-management.repository';
import { ForbiddenException } from '../../../common/exceptions/domain.exception';
import {
  createLearningPlatformAuditFixture,
  createLearningPlatformTestAccount,
  useLearningPlatformIntegrationDatabase,
} from './learning-platform.integration-fixtures';

describe('Learning platform role management PostgreSQL', () => {
  const integrationDatabase = useLearningPlatformIntegrationDatabase();
  let prisma: PrismaService;
  let bootstrap: PrismaLearningPlatformBootstrapRepository;
  let repository: PrismaLearningPlatformRoleManagementRepository;

  beforeAll(() => {
    prisma = integrationDatabase.getClient();
    bootstrap = new PrismaLearningPlatformBootstrapRepository(prisma);
    repository = new PrismaLearningPlatformRoleManagementRepository(prisma);
  });

  async function createAccount(): Promise<string> {
    return createLearningPlatformTestAccount(prisma);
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
        createLearningPlatformAuditFixture({
          id: 'audit-older',
          actorUserId,
          action: 'AUDIT_PAGE_OLDER',
          targetId: 'target-older',
          occurredAt: new Date(now - 2_000),
          expiresAt: new Date(now + 60_000),
        }),
        createLearningPlatformAuditFixture({
          id: 'audit-tie-a',
          actorUserId,
          action: 'AUDIT_PAGE_NEWER',
          targetId: 'target-newer',
          occurredAt: new Date(now - 1_000),
          expiresAt: new Date(now + 60_000),
        }),
        createLearningPlatformAuditFixture({
          id: 'audit-tie-z',
          actorUserId,
          action: 'AUDIT_PAGE_NEWER',
          targetId: 'target-newer',
          occurredAt: new Date(now - 1_000),
          expiresAt: new Date(now + 60_000),
        }),
        createLearningPlatformAuditFixture({
          id: 'audit-expired',
          actorUserId,
          action: 'AUDIT_PAGE_EXPIRED',
          targetId: 'target-expired',
          reason: 'Expired audit integration fixture',
          occurredAt: new Date(now),
          expiresAt: new Date(now - 1_000),
        }),
      ],
    });

    const firstPage = await repository.listAuditEvents({
      actorUserId: actorUserId,
      first: 1,
      afterCursor: null,
    });
    expect(firstPage.events.map(({ id }) => id)).toEqual(['audit-tie-z']);
    expect(firstPage.hasNextPage).toBe(true);
    expect(firstPage.events[0]?.actorKey).toBe(`user:${actorUserId}`);

    const secondPage = await repository.listAuditEvents({
      actorUserId: actorUserId,
      first: 1,
      afterCursor: firstPage.endCursor,
    });
    expect(secondPage.events.map(({ id }) => id)).toEqual(['audit-tie-a']);
    expect(secondPage.hasNextPage).toBe(true);

    const thirdPage = await repository.listAuditEvents({
      actorUserId: actorUserId,
      first: 1,
      afterCursor: secondPage.endCursor,
    });
    expect(thirdPage.events.map(({ id }) => id)).toEqual(['audit-older']);
    expect(thirdPage.hasNextPage).toBe(false);
  });

  it('should_return_the_moderation_case_each_stored_audit_event_refers_to', async () => {
    const actorUserId = await createFirstAdmin();
    await prisma.platformAuditEvent.deleteMany();
    const now = Date.now();
    const expiresAt = new Date(now + 60_000);
    await prisma.platformAuditEvent.createMany({
      data: [
        createLearningPlatformAuditFixture({
          id: 'audit-case-resolved',
          actorUserId,
          action: 'MODERATION_CASE_RESOLVED',
          targetKind: 'MODERATION_CASE',
          targetId: 'case-resolved',
          details: { caseId: 'case-resolved' },
          occurredAt: new Date(now - 1_000),
          expiresAt,
        }),
        createLearningPlatformAuditFixture({
          id: 'audit-lineage-blocked',
          actorUserId,
          action: 'MODERATION_LINEAGE_BLOCKED',
          targetKind: 'TEST_LINEAGE',
          targetId: 'lineage-root',
          details: { caseId: 'case-opened', rootLineageId: 'lineage-root' },
          occurredAt: new Date(now - 2_000),
          expiresAt,
        }),
        createLearningPlatformAuditFixture({
          id: 'audit-lineage-blocked-malformed',
          actorUserId,
          action: 'MODERATION_LINEAGE_BLOCKED',
          targetKind: 'TEST_LINEAGE',
          targetId: 'lineage-other',
          details: { caseId: 42 },
          occurredAt: new Date(now - 3_000),
          expiresAt,
        }),
        createLearningPlatformAuditFixture({
          id: 'audit-test-reviewed',
          actorUserId,
          action: 'MODERATION_TEST_REVIEWED',
          targetKind: 'TEST',
          targetId: 'test-reviewed',
          details: { caseId: 'unrelated-detail' },
          occurredAt: new Date(now - 4_000),
          expiresAt,
        }),
      ],
    });

    const page = await repository.listAuditEvents({ actorUserId, first: 20, afterCursor: null });

    expect(page.events.map(({ id, caseId }) => ({ id, caseId }))).toEqual([
      { id: 'audit-case-resolved', caseId: 'case-resolved' },
      { id: 'audit-lineage-blocked', caseId: 'case-opened' },
      { id: 'audit-lineage-blocked-malformed', caseId: null },
      { id: 'audit-test-reviewed', caseId: null },
    ]);
  });

  it.each(['MODERATOR', 'SENIOR_MODERATOR'] as const)(
    'should_read_the_%s_role_of_the_signed_in_user',
    async (role) => {
      const actorUserId = await createFirstAdmin();
      const userId = await createAccount();
      await repository.changeRole({
        actorUserId,
        targetUserId: userId,
        role,
        expectedRevision: null,
        reason: 'Approved staff appointment',
        idempotencyKey: randomUUID(),
        requestId: randomUUID(),
      });

      await expect(repository.findRoleOfUser(userId)).resolves.toEqual({ role });
    },
  );

  it('should_read_the_platform_admin_role_of_the_signed_in_user', async () => {
    const adminUserId = await createFirstAdmin();

    await expect(repository.findRoleOfUser(adminUserId)).resolves.toEqual({
      role: 'PLATFORM_ADMIN',
    });
  });

  it('should_read_no_role_for_a_signed_in_user_without_an_assignment', async () => {
    const userId = await createAccount();

    await expect(repository.findRoleOfUser(userId)).resolves.toEqual({ role: null });
  });

  it('should_deny_a_non_admin_from_reading_platform_audit_events', async () => {
    const ordinaryUser = await createAccount();

    await expect(
      repository.listAuditEvents({ actorUserId: ordinaryUser, first: 20, afterCursor: null }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
