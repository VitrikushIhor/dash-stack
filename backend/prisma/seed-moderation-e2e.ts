import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'bcrypt';
import { PrismaService } from 'nestjs-prisma';
import { Pool } from 'pg';
import { BootstrapLearningPlatformAdminUseCase } from '../src/learning/application/use-cases/platform-administration/bootstrap-learning-platform-admin.use-case';
import { LEARNING_PLATFORM_BOOTSTRAP_RESULT } from '../src/learning/domain/platform/learning-platform-bootstrap';
import { PrismaLearningPlatformBootstrapRepository } from '../src/learning/infrastructure/persistence/platform-administration/prisma-learning-platform-bootstrap.repository';
import { isLocalDatabaseUrl } from './reset-safety';

const ISOLATED_DATABASE_NAME = /e2e/i;
const BOOTSTRAP_REASON = 'Moderation console E2E bootstrap administrator';

const MODERATION_E2E_PASSWORD = 'secret42';

const accounts = [
  { email: 'moderation-admin-e2e@dashstack.app', firstName: 'Admin', lastName: 'E2E' },
  { email: 'moderation-senior-e2e@dashstack.app', firstName: 'Senior', lastName: 'E2E' },
  { email: 'moderation-moderator-e2e@dashstack.app', firstName: 'Moderator', lastName: 'E2E' },
  { email: 'moderation-downgrade-e2e@dashstack.app', firstName: 'Downgrade', lastName: 'E2E' },
  { email: 'moderation-norole-e2e@dashstack.app', firstName: 'Norole', lastName: 'E2E' },
  { email: 'moderation-target-e2e@dashstack.app', firstName: 'Target', lastName: 'E2E' },
  { email: 'moderation-author-e2e@dashstack.app', firstName: 'Author', lastName: 'E2E' },
] as const;

const [adminAccount] = accounts;

function isolatedDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required to seed moderation E2E accounts');

  const databaseName = new URL(databaseUrl).pathname.replace(/^\//, '');
  if (!isLocalDatabaseUrl(databaseUrl) || !ISOLATED_DATABASE_NAME.test(databaseName)) {
    throw new Error(
      'Refusing to seed: moderation E2E accounts go only into a local database whose name contains "e2e"',
    );
  }
  return databaseUrl;
}

const pool = new Pool({ connectionString: isolatedDatabaseUrl() });
const prisma = new PrismaService({ prismaOptions: { adapter: new PrismaPg(pool) } });

async function seedModerationE2EAccounts(): Promise<void> {
  const password = await hash(MODERATION_E2E_PASSWORD, 10);

  for (const account of accounts) {
    await prisma.user.upsert({
      where: { email: account.email },
      update: { ...account, password, emailVerified: new Date() },
      create: { ...account, password, emailVerified: new Date() },
    });
  }

  const admin = await prisma.user.findUniqueOrThrow({
    where: { email: adminAccount.email },
    select: { id: true },
  });
  const result = await new BootstrapLearningPlatformAdminUseCase(
    new PrismaLearningPlatformBootstrapRepository(prisma),
  ).execute({ userId: admin.id, reason: BOOTSTRAP_REASON });

  process.stdout.write(`Moderation E2E administrator: ${result}\n`);
  if (result === LEARNING_PLATFORM_BOOTSTRAP_RESULT.ALREADY_BOOTSTRAPPED) {
    process.stdout.write(
      'The platform was already bootstrapped. The E2E administrator must already hold PLATFORM_ADMIN.\n',
    );
  }
}

seedModerationE2EAccounts()
  .catch((error: unknown) => {
    process.exitCode = 1;
    throw error;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
