import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';

export const LEARNING_ATTEMPT_RETENTION_BATCH_SIZE = 100;

@Injectable()
export class LearningAttemptRetentionService {
  private readonly logger = new Logger(LearningAttemptRetentionService.name);

  constructor(private readonly prisma: PrismaService) {}

  async hasErasedPayloadBacklog(): Promise<boolean> {
    const result = await this.prisma.$queryRaw<Array<{ backlog: boolean }>>`
      SELECT EXISTS (
        SELECT 1
        FROM "learning_test_attempts"
        WHERE "erased_at" IS NOT NULL
          AND (
            "answers" <> '{}'::jsonb OR
            "presentation" <> '{}'::jsonb OR
            "result" <> '{}'::jsonb
          )
      ) AS "backlog"
    `;
    if (!result[0]) throw new Error('Learning attempt retention backlog query failed');
    return result[0].backlog;
  }

  async run(limit: number): Promise<number> {
    if (!Number.isInteger(limit) || limit < 1 || limit > LEARNING_ATTEMPT_RETENTION_BATCH_SIZE) {
      throw new Error('Invalid Learning attempt retention batch');
    }

    const erasedAttempts = await this.prisma.$executeRaw`
      WITH victims AS (
        SELECT "id"
        FROM "learning_test_attempts"
        WHERE "erased_at" IS NOT NULL
          AND (
            "answers" <> '{}'::jsonb OR
            "presentation" <> '{}'::jsonb OR
            "result" <> '{}'::jsonb
          )
        ORDER BY "erased_at", "id"
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      )
      UPDATE "learning_test_attempts" AS attempt
      SET "answers" = '{}'::jsonb,
          "presentation" = '{}'::jsonb,
          "result" = '{}'::jsonb
      FROM victims
      WHERE attempt."id" = victims."id"
    `;

    this.logger.log(`Erased Learning attempt payloads removed: attempts=${erasedAttempts}`);
    return erasedAttempts;
  }
}
