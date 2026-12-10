import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { LearningExpiredModerationEvidenceCleanupService } from '../infrastructure/maintenance/learning-expired-moderation-evidence-cleanup.service';

const logger = new Logger('LearningModerationEvidenceCleanupCommand');

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    await app.get(LearningExpiredModerationEvidenceCleanupService).run(new Date());
  } finally {
    await app.close();
  }
}

void main().catch(() => {
  logger.error('Learning moderation evidence cleanup failed');
  process.exitCode = 1;
});
