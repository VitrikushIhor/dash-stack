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

// An opening that still binds an attempt is kept until the attempt cleanup
// removes that result.
function expiredOpeningWithoutAttempt(now: Date): Prisma.Sql {
  return Prisma.sql`
    FROM "learning_test_openings" AS opening
    WHERE opening."expires_at" <= ${now}
      AND NOT EXISTS (
        SELECT 1
        FROM "learning_test_attempts" AS attempt
        WHERE attempt."opening_id" = opening."id"
      )
  `;
}

@Injectable()
export class LearningExpiredOpeningCleanupService implements LearningCleanupTarget {
  private readonly logger = new Logger(LearningExpiredOpeningCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  run(now: Date): Promise<number> {
    return runBoundedLearningCleanup(this, now);
  }

  async deleteExpiredBatch(now: Date, limit: number): Promise<number> {
    assertValidCleanupBatch(now, limit);

    const deleted = await this.prisma.$executeRaw`
      WITH victims AS (
        SELECT opening."id"
        ${expiredOpeningWithoutAttempt(now)}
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

  async hasExpiredBacklog(now: Date): Promise<boolean> {
    assertValidCleanupCutoff(now);

    const rows = await this.prisma.$queryRaw<LearningCleanupBacklogRow[]>`
      SELECT EXISTS (
        SELECT 1
        ${expiredOpeningWithoutAttempt(now)}
      ) AS "backlog"
    `;
    return readCleanupBacklog(rows);
  }
}
