import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';

export const LEARNING_EXPIRED_RECEIPT_CLEANUP_BATCH_SIZE = 100;
const MAX_BATCHES_PER_RUN = 10;

@Injectable()
export class LearningExpiredReceiptCleanupService {
  private readonly logger = new Logger(LearningExpiredReceiptCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  async run(now: Date): Promise<number> {
    this.assertValidCutoff(now);

    let deletedTotal = 0;
    for (let index = 0; index < MAX_BATCHES_PER_RUN; index += 1) {
      const deleted = await this.runExpiredReceiptsBatch(
        now,
        LEARNING_EXPIRED_RECEIPT_CLEANUP_BATCH_SIZE,
      );
      deletedTotal += deleted;

      if (deleted < LEARNING_EXPIRED_RECEIPT_CLEANUP_BATCH_SIZE) {
        if (!(await this.hasExpiredReceiptBacklog(now))) return deletedTotal;
      }
    }

    if (await this.hasExpiredReceiptBacklog(now)) {
      throw new Error('Learning expired receipt backlog remains after bounded run');
    }
    return deletedTotal;
  }

  async runExpiredReceiptsBatch(now: Date, limit: number): Promise<number> {
    this.assertValidBatch(now, limit);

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

  async hasExpiredReceiptBacklog(now: Date): Promise<boolean> {
    this.assertValidCutoff(now);

    const result = await this.prisma.$queryRaw<Array<{ backlog: boolean }>>`
      SELECT EXISTS (
        SELECT 1
        FROM "learning_operation_receipts"
        WHERE "expires_at" <= ${now}
      ) AS "backlog"
    `;
    const first = result[0];
    if (!first) throw new Error('Learning expired receipt backlog query failed');
    return first.backlog;
  }

  private assertValidBatch(now: Date, limit: number): void {
    this.assertValidCutoff(now);
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > LEARNING_EXPIRED_RECEIPT_CLEANUP_BATCH_SIZE
    ) {
      throw new Error('Invalid Learning receipt cleanup batch');
    }
  }

  private assertValidCutoff(now: Date): void {
    if (Number.isNaN(now.getTime()) || now.getTime() > Date.now()) {
      throw new Error('Invalid Learning receipt cleanup batch');
    }
  }
}
