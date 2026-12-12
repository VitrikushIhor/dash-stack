import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { LEARNING_MODERATION_CASE_STATE } from '../../domain/moderation/learning-moderation';
import {
  assertValidCleanupBatch,
  assertValidCleanupCutoff,
  type LearningCleanupBacklogRow,
  type LearningCleanupTarget,
  readCleanupBacklog,
  runBoundedLearningCleanup,
} from './bounded-learning-cleanup';

// Evidence of a closed case outlives its retention window while any restriction the
// case created is still active.
function expiredClosedCaseEvidence(now: Date): Prisma.Sql {
  return Prisma.sql`
    FROM "learning_moderation_evidence" AS evidence
    INNER JOIN "learning_moderation_cases" AS moderation_case
      ON moderation_case."id" = evidence."case_id"
    WHERE moderation_case."state" = ${LEARNING_MODERATION_CASE_STATE.CLOSED}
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
  `;
}

@Injectable()
export class LearningExpiredModerationEvidenceCleanupService implements LearningCleanupTarget {
  private readonly logger = new Logger(LearningExpiredModerationEvidenceCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  run(now: Date): Promise<number> {
    return runBoundedLearningCleanup(this, now);
  }

  async deleteExpiredBatch(now: Date, limit: number): Promise<number> {
    assertValidCleanupBatch(now, limit);

    const deleted = await this.prisma.$executeRaw`
      WITH victims AS (
        SELECT evidence."id"
        ${expiredClosedCaseEvidence(now)}
        ORDER BY moderation_case."evidence_expires_at", evidence."id"
        LIMIT ${limit}
        FOR UPDATE OF evidence SKIP LOCKED
      )
      DELETE FROM "learning_moderation_evidence" AS evidence
      USING victims
      WHERE evidence."id" = victims."id"
    `;

    if (deleted > 0) {
      this.logger.log(`Expired Learning moderation evidence removed: evidence=${deleted}`);
    }
    return deleted;
  }

  async hasExpiredBacklog(now: Date): Promise<boolean> {
    assertValidCleanupCutoff(now);

    const rows = await this.prisma.$queryRaw<LearningCleanupBacklogRow[]>`
      SELECT EXISTS (
        SELECT 1
        ${expiredClosedCaseEvidence(now)}
      ) AS "backlog"
    `;
    return readCleanupBacklog(rows);
  }
}
