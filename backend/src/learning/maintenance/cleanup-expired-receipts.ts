import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { LearningExpiredReceiptCleanupService } from '../infrastructure/maintenance/learning-expired-receipt-cleanup.service';

const logger = new Logger('LearningExpiredReceiptCleanupCommand');

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const service = app.get(LearningExpiredReceiptCleanupService);
    await service.run(new Date());
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : 'Learning expired receipt cleanup failed');
  process.exitCode = 1;
});
