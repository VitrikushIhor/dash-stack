import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';
import {
  assertValidCleanupBatch,
  assertValidCleanupCutoff,
  type LearningCleanupBacklogRow,
  type LearningCleanupTarget,
  readCleanupBacklog,
  runBoundedLearningCleanup,
} from './bounded-learning-cleanup';

@Injectable()
export class LearningExpiredReceiptCleanupService implements LearningCleanupTarget {
  private readonly logger = new Logger(LearningExpiredReceiptCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  run(now: Date): Promise<number> {
    return runBoundedLearningCleanup(this, now);
  }

  async deleteExpiredBatch(now: Date, limit: number): Promise<number> {
    assertValidCleanupBatch(now, limit);

    const deleted = await this.prisma.$executeRaw`
      WITH victims AS (
        SELECT "id"
        FROM "learning_operation_receipts"
        WHERE "expires_at" <= ${now}
        ORDER BY "expires_at", "id"
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      )
      DELETE FROM "learning_operation_receipts" AS receipt
      USING victims
      WHERE receipt."id" = victims."id"
    `;

    if (deleted > 0) {
      this.logger.log(`Expired Learning operation receipts removed: receipts=${deleted}`);
    }
    return deleted;
  }

  async hasExpiredBacklog(now: Date): Promise<boolean> {
    assertValidCleanupCutoff(now);

    const rows = await this.prisma.$queryRaw<LearningCleanupBacklogRow[]>`
      SELECT EXISTS (
        SELECT 1
        FROM "learning_operation_receipts"
        WHERE "expires_at" <= ${now}
      ) AS "backlog"
    `;
    return readCleanupBacklog(rows);
  }
}
