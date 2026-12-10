import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';

export const LEARNING_EXPIRED_MODERATION_EVIDENCE_BATCH_SIZE = 100;
const MAX_BATCHES_PER_RUN = 10;

@Injectable()
export class LearningExpiredModerationEvidenceCleanupService {
  private readonly logger = new Logger(LearningExpiredModerationEvidenceCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  async run(now: Date): Promise<number> {
    let deleted = 0;

    for (let batch = 0; batch < MAX_BATCHES_PER_RUN; batch += 1) {
      const count = await this.runExpiredEvidenceBatch(
        now,
        LEARNING_EXPIRED_MODERATION_EVIDENCE_BATCH_SIZE,
      );
      deleted += count;
      if (count < LEARNING_EXPIRED_MODERATION_EVIDENCE_BATCH_SIZE) {
        if (await this.hasExpiredEvidenceBacklog(now)) {
          continue;
        }
        this.logger.log(`Expired Learning moderation evidence removed: evidence=${deleted}`);
        return deleted;
      }
    }

    if (await this.hasExpiredEvidenceBacklog(now)) {
      throw new Error('Learning expired moderation evidence backlog remains after bounded run');
    }

    this.logger.log(`Expired Learning moderation evidence removed: evidence=${deleted}`);
    return deleted;
  }

  async runExpiredEvidenceBatch(now: Date, limit: number): Promise<number> {
    this.validateBatch(now, limit);

    return this.prisma.$executeRaw`
      WITH victims AS (
        SELECT evidence."id"
        FROM "learning_moderation_evidence" AS evidence
        INNER JOIN "learning_moderation_cases" AS moderation_case
          ON moderation_case."id" = evidence."case_id"
        WHERE moderation_case."state" = 'CLOSED'
          AND moderation_case."evidence_expires_at" <= ${now}
          AND NOT EXISTS (
            SELECT 1 FROM "learning_test_restrictions" AS test_restriction
            WHERE test_restriction."case_id" = moderation_case."id"
              AND test_restriction."lifted_at" IS NULL
          )
          AND NOT EXISTS (
            SELECT 1 FROM "learning_topic_restrictions" AS topic_restriction
            WHERE topic_restriction."case_id" = moderation_case."id"
              AND topic_restriction."lifted_at" IS NULL
          )
        ORDER BY moderation_case."evidence_expires_at", evidence."id"
        LIMIT ${limit}
        FOR UPDATE OF evidence SKIP LOCKED
      )
      DELETE FROM "learning_moderation_evidence" AS evidence
      USING victims
      WHERE evidence."id" = victims."id"
    `;
  }

  async hasExpiredEvidenceBacklog(now: Date): Promise<boolean> {
    this.validateBatch(now, 1);
    const result = await this.prisma.$queryRaw<Array<{ backlog: boolean }>>`
      SELECT EXISTS (
        SELECT 1
        FROM "learning_moderation_evidence" AS evidence
        INNER JOIN "learning_moderation_cases" AS moderation_case
          ON moderation_case."id" = evidence."case_id"
        WHERE moderation_case."state" = 'CLOSED'
          AND moderation_case."evidence_expires_at" <= ${now}
          AND NOT EXISTS (
            SELECT 1 FROM "learning_test_restrictions" AS test_restriction
            WHERE test_restriction."case_id" = moderation_case."id"
              AND test_restriction."lifted_at" IS NULL
          )
          AND NOT EXISTS (
            SELECT 1 FROM "learning_topic_restrictions" AS topic_restriction
            WHERE topic_restriction."case_id" = moderation_case."id"
              AND topic_restriction."lifted_at" IS NULL
          )
      ) AS "backlog"
    `;
    if (!result[0]) throw new Error('Learning expired moderation evidence backlog query failed');
    return result[0].backlog;
  }

  private validateBatch(now: Date, limit: number): void {
    if (
      Number.isNaN(now.getTime()) ||
      now.getTime() > Date.now() ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > LEARNING_EXPIRED_MODERATION_EVIDENCE_BATCH_SIZE
    ) {
      throw new Error('Invalid Learning moderation evidence cleanup batch');
    }
  }
}
