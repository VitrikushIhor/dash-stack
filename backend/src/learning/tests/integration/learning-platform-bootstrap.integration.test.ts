import { createHash, randomUUID } from 'node:crypto';
import { addYears } from 'date-fns';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { PrismaLearningPlatformBootstrapRepository } from '../../infrastructure/persistence/prisma-learning-platform-bootstrap.repository';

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

describe('Learning platform bootstrap PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let repository: PrismaLearningPlatformBootstrapRepository;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    repository = new PrismaLearningPlatformBootstrapRepository(prisma);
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

  const reason = 'Approved initial moderation access';

  it('should_assign_and_audit_only_the_explicit_existing_account', async () => {
    const selectedUserId = await createAccount();

    await expect(repository.bootstrapFirstPlatformAdmin(selectedUserId, reason)).resolves.toBe(
      'bootstrapped',
    );

    await expect(
      prisma.platformRoleAssignment.findUniqueOrThrow({ where: { userId: selectedUserId } }),
    ).resolves.toMatchObject({ role: 'PLATFORM_ADMIN', assignedByUserId: null, revision: 0 });
    await expect(
      prisma.platformBootstrap.findUniqueOrThrow({ where: { key: 'FIRST_PLATFORM_ADMIN' } }),
    ).resolves.toMatchObject({
      selectedAccountKey: createHash('sha256').update(selectedUserId).digest('hex'),
    });
    const audit = await prisma.platformAuditEvent.findFirstOrThrow({
      where: { targetId: selectedUserId },
    });
    expect(audit).toMatchObject({
      action: 'PLATFORM_ADMIN_BOOTSTRAPPED',
      targetKind: 'USER',
      reason,
      details: { role: 'PLATFORM_ADMIN', bootstrapKey: 'FIRST_PLATFORM_ADMIN' },
    });
    expect(audit.expiresAt).toEqual(addYears(audit.occurredAt, 1));
  });

  it('should_not_restore_a_revoked_role_when_the_same_bootstrap_is_retried', async () => {
    const selectedUserId = await createAccount();
    await repository.bootstrapFirstPlatformAdmin(selectedUserId, reason);
    await prisma.platformRoleAssignment.delete({ where: { userId: selectedUserId } });

    await expect(
      repository.bootstrapFirstPlatformAdmin(selectedUserId, 'Retry after revocation'),
    ).resolves.toBe('already_bootstrapped');

    await expect(
      prisma.platformRoleAssignment.findUnique({ where: { userId: selectedUserId } }),
    ).resolves.toBeNull();
    await expect(prisma.platformAuditEvent.count()).resolves.toBe(1);
  });

  it('should_reject_a_different_account_after_bootstrap_without_assigning_it', async () => {
    const selectedUserId = await createAccount();
    const otherUserId = await createAccount();
    await repository.bootstrapFirstPlatformAdmin(selectedUserId, reason);

    await expect(repository.bootstrapFirstPlatformAdmin(otherUserId, reason)).rejects.toThrow(
      'The first platform administrator bootstrap is complete',
    );

    await expect(
      prisma.platformRoleAssignment.findUnique({ where: { userId: otherUserId } }),
    ).resolves.toBeNull();
    await expect(prisma.platformAuditEvent.count()).resolves.toBe(1);
  });

  it('should_reject_a_missing_account_without_recording_bootstrap_state', async () => {
    await expect(repository.bootstrapFirstPlatformAdmin('missing-user', reason)).rejects.toThrow(
      'Selected platform administrator account not found',
    );

    await expect(prisma.platformBootstrap.count()).resolves.toBe(0);
    await expect(prisma.platformRoleAssignment.count()).resolves.toBe(0);
    await expect(prisma.platformAuditEvent.count()).resolves.toBe(0);
  });

  it('should_commit_only_one_audited_assignment_for_concurrent_same_account_runs', async () => {
    const selectedUserId = await createAccount();

    await expect(
      Promise.all([
        repository.bootstrapFirstPlatformAdmin(selectedUserId, reason),
        repository.bootstrapFirstPlatformAdmin(selectedUserId, reason),
      ]),
    ).resolves.toEqual(['bootstrapped', 'already_bootstrapped']);

    await expect(prisma.platformRoleAssignment.count()).resolves.toBe(1);
    await expect(prisma.platformBootstrap.count()).resolves.toBe(1);
    await expect(prisma.platformAuditEvent.count()).resolves.toBe(1);
  });
});
