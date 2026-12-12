import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { BadRequestException, InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';

export const LEARNING_ATTEMPT_RETENTION_BATCH_SIZE = 100;

const ERASED_ATTEMPT_WITH_PAYLOAD = Prisma.sql`
  "erased_at" IS NOT NULL
  AND (
    "answers" <> '{}'::jsonb OR
    "presentation" <> '{}'::jsonb OR
    "result" <> '{}'::jsonb
  )
`;

function isValidBatchSize(limit: number): boolean {
  const positiveInteger = Number.isInteger(limit) && limit >= 1;
  return positiveInteger && limit <= LEARNING_ATTEMPT_RETENTION_BATCH_SIZE;
}

@Injectable()
export class LearningAttemptRetentionService {
  private readonly logger = new Logger(LearningAttemptRetentionService.name);

  constructor(private readonly prisma: PrismaService) {}

  async hasErasedPayloadBacklog(): Promise<boolean> {
    const [row] = await this.prisma.$queryRaw<Array<{ backlog: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM "learning_test_attempts" WHERE ${ERASED_ATTEMPT_WITH_PAYLOAD}
      ) AS "backlog"
    `;
    if (row === undefined) {
      throw new InternalErrorException(LEARNING_ERRORS.ATTEMPT_RETENTION_BACKLOG_UNAVAILABLE);
    }
    return row.backlog;
  }

  // Skipped rows are being written by a live request and are picked up by a later run.
  async run(limit: number): Promise<number> {
    if (!isValidBatchSize(limit)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_ATTEMPT_RETENTION_BATCH);
    }
    const erasedAttempts = await this.prisma.$executeRaw`
      WITH victims AS (
        SELECT "id"
        FROM "learning_test_attempts"
        WHERE ${ERASED_ATTEMPT_WITH_PAYLOAD}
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
