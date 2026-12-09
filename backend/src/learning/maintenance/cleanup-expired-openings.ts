import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { LearningExpiredOpeningCleanupService } from '../infrastructure/maintenance/learning-expired-opening-cleanup.service';

const logger = new Logger('LearningExpiredOpeningCleanupCommand');

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const service = app.get(LearningExpiredOpeningCleanupService);
    await service.run(new Date());
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : 'Learning expired opening cleanup failed');
  process.exitCode = 1;
});
