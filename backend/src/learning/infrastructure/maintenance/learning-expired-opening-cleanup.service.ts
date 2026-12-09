import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';

export const LEARNING_EXPIRED_OPENING_CLEANUP_BATCH_SIZE = 100;
const MAX_BATCHES_PER_RUN = 10;

@Injectable()
export class LearningExpiredOpeningCleanupService {
  private readonly logger = new Logger(LearningExpiredOpeningCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  async run(now: Date): Promise<number> {
    this.assertValidCutoff(now);

    let deletedTotal = 0;
    for (let index = 0; index < MAX_BATCHES_PER_RUN; index += 1) {
      const deleted = await this.runExpiredOpeningsBatch(
        now,
        LEARNING_EXPIRED_OPENING_CLEANUP_BATCH_SIZE,
      );
      deletedTotal += deleted;

      if (deleted < LEARNING_EXPIRED_OPENING_CLEANUP_BATCH_SIZE) {
        if (!(await this.hasExpiredOpeningBacklog(now))) return deletedTotal;
      }
    }

    if (await this.hasExpiredOpeningBacklog(now)) {
      throw new Error('Learning expired opening backlog remains after bounded run');
    }
    return deletedTotal;
  }

  async runExpiredOpeningsBatch(now: Date, limit: number): Promise<number> {
    this.assertValidBatch(now, limit);

    const deleted = await this.prisma.$executeRaw`
      WITH victims AS (
        SELECT opening."id"
        FROM "learning_test_openings" AS opening
        WHERE opening."expires_at" <= ${now}
          AND NOT EXISTS (
            SELECT 1
            FROM "learning_test_attempts" AS attempt
            WHERE attempt."opening_id" = opening."id"
          )
        ORDER BY opening."expires_at", opening."id"
        LIMIT ${limit}
        FOR UPDATE OF opening SKIP LOCKED
      )
      DELETE FROM "learning_test_openings" AS opening
      USING victims
      WHERE opening."id" = victims."id"
    `;

    if (deleted > 0) {
      this.logger.log(`Expired Learning openings removed: openings=${deleted}`);
    }
    return deleted;
  }

  async hasExpiredOpeningBacklog(now: Date): Promise<boolean> {
    this.assertValidCutoff(now);

    const result = await this.prisma.$queryRaw<Array<{ backlog: boolean }>>`
      SELECT EXISTS (
        SELECT 1
        FROM "learning_test_openings" AS opening
        WHERE opening."expires_at" <= ${now}
          AND NOT EXISTS (
            SELECT 1
            FROM "learning_test_attempts" AS attempt
            WHERE attempt."opening_id" = opening."id"
          )
      ) AS "backlog"
    `;
    const first = result[0];
    if (!first) throw new Error('Learning expired opening backlog query failed');
    return first.backlog;
  }

  private assertValidBatch(now: Date, limit: number): void {
    this.assertValidCutoff(now);
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > LEARNING_EXPIRED_OPENING_CLEANUP_BATCH_SIZE
    ) {
      throw new Error('Invalid Learning opening cleanup batch');
    }
  }

  private assertValidCutoff(now: Date): void {
    if (Number.isNaN(now.getTime()) || now.getTime() > Date.now()) {
      throw new Error('Invalid Learning opening cleanup batch');
    }
  }
}
