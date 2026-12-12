import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { LEARNING_MEDIA_LIMITS } from '../domain/topics/learning-media.types';
import { LearningMediaCleanupService } from '../infrastructure/maintenance/learning-media-cleanup.service';

const logger = new Logger('LearningMediaCleanupCommand');

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const cleanup = app.get(LearningMediaCleanupService);
    const result = await cleanup.run(new Date(), LEARNING_MEDIA_LIMITS.MAX_CLEANUP_BATCH_SIZE);
    logger.log(`Learning media cleanup completed: deleted=${result.deleted}`);
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : 'Learning media cleanup failed');
  process.exitCode = 1;
});
