import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { LearningExpiredAttemptCleanupService } from '../infrastructure/maintenance/learning-expired-attempt-cleanup.service';

const logger = new Logger('LearningExpiredAttemptCleanupCommand');

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const service = app.get(LearningExpiredAttemptCleanupService);
    await service.run(new Date());
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : 'Learning expired attempt cleanup failed');
  process.exitCode = 1;
});
