import { type INestApplicationContext, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';

export function runLearningMaintenanceCommand(
  name: string,
  task: (app: INestApplicationContext) => Promise<unknown>,
): void {
  const logger = new Logger(name);

  const main = async (): Promise<void> => {
    const app = await NestFactory.createApplicationContext(AppModule);
    try {
      await task(app);
    } finally {
      await app.close();
    }
  };

  void main().catch((error: unknown) => {
    logger.error(error instanceof Error ? error.message : `${name} failed`);
    process.exitCode = 1;
  });
}
