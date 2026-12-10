import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { LearningExpiredVersionMediaUseCleanupService } from '../infrastructure/maintenance/learning-expired-version-media-use-cleanup.service';

const logger = new Logger('LearningExpiredVersionMediaUseCleanupCommand');

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    await app.get(LearningExpiredVersionMediaUseCleanupService).run(new Date());
  } finally {
    await app.close();
  }
}

void main().catch(() => {
  logger.error('Learning version media-use cleanup failed');
  process.exitCode = 1;
});
