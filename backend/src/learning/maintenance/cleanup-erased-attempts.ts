import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { AppModule } from '../../app.module';
import { LEARNING_ERRORS } from '../domain/constant/learning-errors';
import {
  LEARNING_ATTEMPT_RETENTION_BATCH_SIZE,
  LearningAttemptRetentionService,
} from '../infrastructure/maintenance/learning-attempt-retention.service';

const logger = new Logger('LearningAttemptRetentionCommand');
const MAX_BATCHES = 10;

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const service = app.get(LearningAttemptRetentionService);

    for (let index = 0; index < MAX_BATCHES; index += 1) {
      const erasedAttempts = await service.run(LEARNING_ATTEMPT_RETENTION_BATCH_SIZE);
      if (erasedAttempts < LEARNING_ATTEMPT_RETENTION_BATCH_SIZE) return;
    }

    if (await service.hasErasedPayloadBacklog()) {
      throw new InternalErrorException(LEARNING_ERRORS.ATTEMPT_RETENTION_BACKLOG_EXCEEDED);
    }
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : 'Learning attempt retention failed');
  process.exitCode = 1;
});
