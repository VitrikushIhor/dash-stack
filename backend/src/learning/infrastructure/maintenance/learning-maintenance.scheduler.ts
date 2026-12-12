import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from 'nestjs-prisma';
import { LEARNING_MEDIA_LIMITS } from '../../domain/topics/learning-media.types';
import { runBoundedLearningCleanup } from './bounded-learning-cleanup';
import { LearningAttemptRetentionService } from './learning-attempt-retention.service';
import { LearningExpiredAttemptCleanupService } from './learning-expired-attempt-cleanup.service';
import { LearningExpiredModerationEvidenceCleanupService } from './learning-expired-moderation-evidence-cleanup.service';
import { LearningExpiredOpeningCleanupService } from './learning-expired-opening-cleanup.service';
import { LearningExpiredReceiptCleanupService } from './learning-expired-receipt-cleanup.service';
import { LearningExpiredVersionMediaUseCleanupService } from './learning-expired-version-media-use-cleanup.service';
import { LearningMediaCleanupService } from './learning-media-cleanup.service';

const LEARNING_MAINTENANCE_SCHEDULE = {
  JOB_NAME: 'learning-hourly-maintenance',
  LOCK_KEY: 'learning-hourly-maintenance',
  // Below the hourly period, so a stuck run releases the lock before the next one starts.
  LOCK_TIMEOUT_MS: 50 * 60 * 1_000,
  LOCK_MAX_WAIT_MS: 10_000,
} as const;

type MaintenanceTask = {
  readonly name: string;
  readonly run: (now: Date) => Promise<unknown>;
};

type LockRow = { readonly acquired: boolean };

@Injectable()
export class LearningMaintenanceScheduler {
  private readonly logger = new Logger(LearningMaintenanceScheduler.name);
  private readonly tasks: readonly MaintenanceTask[];

  constructor(
    private readonly prisma: PrismaService,
    receipts: LearningExpiredReceiptCleanupService,
    openings: LearningExpiredOpeningCleanupService,
    attempts: LearningExpiredAttemptCleanupService,
    erasedAttempts: LearningAttemptRetentionService,
    evidence: LearningExpiredModerationEvidenceCleanupService,
    versionMediaUses: LearningExpiredVersionMediaUseCleanupService,
    media: LearningMediaCleanupService,
  ) {
    // Evidence and version media uses go before media, so the assets they release are swept in the same run.
    this.tasks = [
      { name: 'expired-receipts', run: (now) => receipts.run(now) },
      { name: 'expired-openings', run: (now) => openings.run(now) },
      { name: 'expired-attempts', run: (now) => attempts.run(now) },
      {
        name: 'erased-attempts',
        run: (now) =>
          runBoundedLearningCleanup(
            {
              deleteExpiredBatch: (_cutoff, limit) => erasedAttempts.run(limit),
              hasExpiredBacklog: () => erasedAttempts.hasErasedPayloadBacklog(),
            },
            now,
          ),
      },
      { name: 'expired-moderation-evidence', run: (now) => evidence.run(now) },
      { name: 'expired-version-media-uses', run: (now) => versionMediaUses.run(now) },
      {
        name: 'unreferenced-media',
        run: (now) => media.run(now, LEARNING_MEDIA_LIMITS.MAX_CLEANUP_BATCH_SIZE),
      },
    ];
  }

  @Cron(CronExpression.EVERY_HOUR, {
    name: LEARNING_MAINTENANCE_SCHEDULE.JOB_NAME,
    waitForCompletion: true,
  })
  async runHourly(): Promise<void> {
    await this.runExclusively(new Date());
  }

  // Every API replica fires the job; the transaction-scoped advisory lock lets one of them run it.
  async runExclusively(now: Date): Promise<boolean> {
    return this.prisma.$transaction(
      async (transaction) => {
        const [lock] = await transaction.$queryRaw<LockRow[]>`
          SELECT pg_try_advisory_xact_lock(
            hashtextextended(${LEARNING_MAINTENANCE_SCHEDULE.LOCK_KEY}, 0)
          ) AS "acquired"
        `;
        if (lock?.acquired !== true) {
          this.logger.log('Learning maintenance skipped: another instance is running it');
          return false;
        }
        await this.runTasks(now);
        return true;
      },
      {
        timeout: LEARNING_MAINTENANCE_SCHEDULE.LOCK_TIMEOUT_MS,
        maxWait: LEARNING_MAINTENANCE_SCHEDULE.LOCK_MAX_WAIT_MS,
      },
    );
  }

  // One failing task must not starve the others; it is reported and retried next hour.
  private async runTasks(now: Date): Promise<void> {
    const failed = await this.tasks.reduce<Promise<string[]>>(async (previous, task) => {
      const failedSoFar = await previous;
      try {
        await task.run(now);
        return failedSoFar;
      } catch {
        this.logger.error(`Learning maintenance task failed: ${task.name}`);
        return [...failedSoFar, task.name];
      }
    }, Promise.resolve([]));

    if (failed.length > 0) {
      this.logger.error(`Learning maintenance finished with failures: ${failed.join(', ')}`);
      return;
    }
    this.logger.log('Learning maintenance finished');
  }
}
