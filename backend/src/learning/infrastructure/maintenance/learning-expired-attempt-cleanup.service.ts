import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';

export const LEARNING_EXPIRED_ATTEMPT_CLEANUP_BATCH_SIZE = 100;
const MAX_BATCHES_PER_RUN = 10;

@Injectable()
export class LearningExpiredAttemptCleanupService {
  private readonly logger = new Logger(LearningExpiredAttemptCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  async run(now: Date): Promise<number> {
    this.assertValidCutoff(now);

    let deletedTotal = 0;
    for (let index = 0; index < MAX_BATCHES_PER_RUN; index += 1) {
      const deleted = await this.runExpiredAttemptsBatch(
        now,
        LEARNING_EXPIRED_ATTEMPT_CLEANUP_BATCH_SIZE,
      );
      deletedTotal += deleted;

      if (deleted < LEARNING_EXPIRED_ATTEMPT_CLEANUP_BATCH_SIZE) {
        if (!(await this.hasExpiredAttemptBacklog(now))) return deletedTotal;
      }
    }

    if (await this.hasExpiredAttemptBacklog(now)) {
      throw new Error('Learning expired attempt backlog remains after bounded run');
    }
    return deletedTotal;
  }

  async runExpiredAttemptsBatch(now: Date, limit: number): Promise<number> {
    this.assertValidBatch(now, limit);

    const deleted = await this.prisma.$executeRaw`
      WITH victims AS (
        SELECT attempt."id"
        FROM "learning_test_attempts" AS attempt
        JOIN "learning_test_openings" AS opening
          ON opening."id" = attempt."opening_id"
        WHERE attempt."expires_at" <= ${now}
          AND opening."expires_at" <= ${now}
        ORDER BY attempt."expires_at", attempt."id"
        LIMIT ${limit}
        FOR UPDATE OF attempt SKIP LOCKED
      )
      DELETE FROM "learning_test_attempts" AS attempt
      USING victims
      WHERE attempt."id" = victims."id"
    `;

    if (deleted > 0) {
      this.logger.log(`Expired Learning attempts removed: attempts=${deleted}`);
    }
    return deleted;
  }

  async hasExpiredAttemptBacklog(now: Date): Promise<boolean> {
    this.assertValidCutoff(now);

    const result = await this.prisma.$queryRaw<Array<{ backlog: boolean }>>`
      SELECT EXISTS (
        SELECT 1
        FROM "learning_test_attempts" AS attempt
        JOIN "learning_test_openings" AS opening
          ON opening."id" = attempt."opening_id"
        WHERE attempt."expires_at" <= ${now}
          AND opening."expires_at" <= ${now}
      ) AS "backlog"
    `;
    const first = result[0];
    if (!first) throw new Error('Learning expired attempt backlog query failed');
    return first.backlog;
  }

  private assertValidBatch(now: Date, limit: number): void {
    this.assertValidCutoff(now);
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > LEARNING_EXPIRED_ATTEMPT_CLEANUP_BATCH_SIZE
    ) {
      throw new Error('Invalid Learning attempt cleanup batch');
    }
  }

  private assertValidCutoff(now: Date): void {
    if (Number.isNaN(now.getTime()) || now.getTime() > Date.now()) {
      throw new Error('Invalid Learning attempt cleanup batch');
    }
  }
}
