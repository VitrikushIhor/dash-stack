import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import {
  assertValidCleanupBatch,
  assertValidCleanupCutoff,
  type LearningCleanupBacklogRow,
  type LearningCleanupTarget,
  readCleanupBacklog,
  runBoundedLearningCleanup,
} from './bounded-learning-cleanup';

// A result outlives its opening binding only until both have expired, so the
// opening row is left for the opening cleanup.
function expiredAttemptWithExpiredOpening(now: Date): Prisma.Sql {
  return Prisma.sql`
    FROM "learning_test_attempts" AS attempt
    JOIN "learning_test_openings" AS opening
      ON opening."id" = attempt."opening_id"
    WHERE attempt."expires_at" <= ${now}
      AND opening."expires_at" <= ${now}
  `;
}

@Injectable()
export class LearningExpiredAttemptCleanupService implements LearningCleanupTarget {
  private readonly logger = new Logger(LearningExpiredAttemptCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  run(now: Date): Promise<number> {
    return runBoundedLearningCleanup(this, now);
  }

  async deleteExpiredBatch(now: Date, limit: number): Promise<number> {
    assertValidCleanupBatch(now, limit);

    const deleted = await this.prisma.$executeRaw`
      WITH victims AS (
        SELECT attempt."id"
        ${expiredAttemptWithExpiredOpening(now)}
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

  async hasExpiredBacklog(now: Date): Promise<boolean> {
    assertValidCleanupCutoff(now);

    const rows = await this.prisma.$queryRaw<LearningCleanupBacklogRow[]>`
      SELECT EXISTS (
        SELECT 1
        ${expiredAttemptWithExpiredOpening(now)}
      ) AS "backlog"
    `;
    return readCleanupBacklog(rows);
  }
}
