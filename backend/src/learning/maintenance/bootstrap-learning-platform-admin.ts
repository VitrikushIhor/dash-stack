import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaService } from 'nestjs-prisma';
import { Pool } from 'pg';
import { BootstrapLearningPlatformAdminUseCase } from '../application/use-cases/platform-administration/bootstrap-learning-platform-admin.use-case';
import { PrismaLearningPlatformBootstrapRepository } from '../infrastructure/persistence/platform-administration/prisma-learning-platform-bootstrap.repository';
import { parseLearningPlatformBootstrapEnvironment } from './learning-platform-bootstrap-environment';
import {
  buildLearningPlatformBootstrapPoolConfig,
  getLearningPlatformBootstrapFailureMessage,
} from './learning-platform-bootstrap-runtime';

async function main(): Promise<void> {
  const environment = parseLearningPlatformBootstrapEnvironment(process.env);
  const pool = new Pool(buildLearningPlatformBootstrapPoolConfig(environment.DATABASE_URL));

  try {
    const prisma = new PrismaService({ prismaOptions: { adapter: new PrismaPg(pool) } });
    try {
      const useCase = new BootstrapLearningPlatformAdminUseCase(
        new PrismaLearningPlatformBootstrapRepository(prisma),
      );
      const result = await useCase.execute({
        userId: environment.LEARNING_FIRST_PLATFORM_ADMIN_USER_ID,
        reason: environment.LEARNING_FIRST_PLATFORM_ADMIN_REASON,
      });
      process.stdout.write(`${result}\n`);
    } finally {
      await prisma.$disconnect();
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${getLearningPlatformBootstrapFailureMessage(error)}\n`);
  process.exitCode = 1;
});
