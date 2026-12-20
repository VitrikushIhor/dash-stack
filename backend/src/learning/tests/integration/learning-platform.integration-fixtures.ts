import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import type { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';

interface LearningPlatformIntegrationDatabase {
  getClient(): PrismaService;
}

function getLearningTestDatabaseUrl(): string {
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
  return databaseUrl;
}

export function useLearningPlatformIntegrationDatabase(): LearningPlatformIntegrationDatabase {
  let database: IsolatedPostgres | undefined;
  let client: PrismaService | undefined;

  beforeAll(async () => {
    database = await createIsolatedPostgres(getLearningTestDatabaseUrl());
    client = database.prisma;
  }, 60_000);

  beforeEach(async () => {
    const prisma = getClient();
    await prisma.platformAuditEvent.deleteMany();
    await prisma.platformRoleAssignment.deleteMany();
    await prisma.platformBootstrap.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await database?.close();
  });

  function getClient(): PrismaService {
    if (!client) throw new Error('Learning integration database has not initialized');
    return client;
  }

  return { getClient };
}

export async function createLearningPlatformTestAccount(prisma: PrismaService): Promise<string> {
  const id = randomUUID();
  await prisma.user.create({ data: { id, email: `${id}@example.test` } });
  return id;
}

export function createLearningPlatformAuditFixture(input: {
  readonly id: string;
  readonly actorUserId: string;
  readonly action: string;
  readonly targetId: string;
  readonly occurredAt: Date;
  readonly expiresAt: Date;
  readonly reason?: string;
  readonly targetKind?: string;
  readonly details?: Prisma.InputJsonObject;
}): Prisma.PlatformAuditEventCreateManyInput {
  return {
    id: input.id,
    actorUserId: input.actorUserId,
    actorKey: `user:${input.actorUserId}`,
    action: input.action,
    targetKind: input.targetKind ?? 'USER',
    targetId: input.targetId,
    reason: input.reason ?? 'Audit pagination integration fixture',
    requestId: randomUUID(),
    occurredAt: input.occurredAt,
    expiresAt: input.expiresAt,
    details: input.details ?? {},
  };
}
