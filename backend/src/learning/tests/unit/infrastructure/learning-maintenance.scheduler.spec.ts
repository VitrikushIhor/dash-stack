import type { PrismaService } from 'nestjs-prisma';
import { LEARNING_MEDIA_LIMITS } from '../../../domain/topics/learning-media.types';
import type { LearningAttemptRetentionService } from '../../../infrastructure/maintenance/learning-attempt-retention.service';
import type { LearningExpiredAttemptCleanupService } from '../../../infrastructure/maintenance/learning-expired-attempt-cleanup.service';
import type { LearningExpiredModerationEvidenceCleanupService } from '../../../infrastructure/maintenance/learning-expired-moderation-evidence-cleanup.service';
import type { LearningExpiredOpeningCleanupService } from '../../../infrastructure/maintenance/learning-expired-opening-cleanup.service';
import type { LearningExpiredReceiptCleanupService } from '../../../infrastructure/maintenance/learning-expired-receipt-cleanup.service';
import type { LearningExpiredVersionMediaUseCleanupService } from '../../../infrastructure/maintenance/learning-expired-version-media-use-cleanup.service';
import { LearningMaintenanceScheduler } from '../../../infrastructure/maintenance/learning-maintenance.scheduler';
import type { LearningMediaCleanupService } from '../../../infrastructure/maintenance/learning-media-cleanup.service';

type CleanupDouble = { run: jest.Mock<Promise<number>, [Date]> };
type RetentionDouble = {
  run: jest.Mock<Promise<number>, [number]>;
  hasErasedPayloadBacklog: jest.Mock<Promise<boolean>, []>;
};
type MediaDouble = {
  run: jest.Mock<Promise<{ deleted: number }>, [Date, number]>;
};
type TransactionDouble = {
  $queryRaw: jest.Mock<Promise<Array<{ acquired: boolean }>>, [TemplateStringsArray, ...unknown[]]>;
};

describe('LearningMaintenanceScheduler', () => {
  const now = new Date(Date.now() - 1_000);
  const calls: string[] = [];
  let transaction: TransactionDouble;
  let prisma: { $transaction: jest.Mock };
  let receipts: CleanupDouble;
  let openings: CleanupDouble;
  let attempts: CleanupDouble;
  let erasedAttempts: RetentionDouble;
  let evidence: CleanupDouble;
  let versionMediaUses: CleanupDouble;
  let media: MediaDouble;

  function cleanup(name: string): CleanupDouble {
    return {
      run: jest.fn((_now: Date) => {
        calls.push(name);
        return Promise.resolve(0);
      }),
    };
  }

  function createScheduler(): LearningMaintenanceScheduler {
    return new LearningMaintenanceScheduler(
      prisma as unknown as PrismaService,
      receipts as unknown as LearningExpiredReceiptCleanupService,
      openings as unknown as LearningExpiredOpeningCleanupService,
      attempts as unknown as LearningExpiredAttemptCleanupService,
      erasedAttempts as unknown as LearningAttemptRetentionService,
      evidence as unknown as LearningExpiredModerationEvidenceCleanupService,
      versionMediaUses as unknown as LearningExpiredVersionMediaUseCleanupService,
      media as unknown as LearningMediaCleanupService,
    );
  }

  beforeEach(() => {
    calls.length = 0;
    transaction = { $queryRaw: jest.fn().mockResolvedValue([{ acquired: true }]) };
    prisma = {
      $transaction: jest.fn((callback: (tx: TransactionDouble) => Promise<boolean>) =>
        callback(transaction),
      ),
    };
    receipts = cleanup('expired-receipts');
    openings = cleanup('expired-openings');
    attempts = cleanup('expired-attempts');
    erasedAttempts = {
      run: jest.fn((_limit: number) => {
        calls.push('erased-attempts');
        return Promise.resolve(0);
      }),
      hasErasedPayloadBacklog: jest.fn().mockResolvedValue(false),
    };
    evidence = cleanup('expired-moderation-evidence');
    versionMediaUses = cleanup('expired-version-media-uses');
    media = {
      run: jest.fn((_before: Date, _limit: number) => {
        calls.push('unreferenced-media');
        return Promise.resolve({ deleted: 0 });
      }),
    };
  });

  describe('when the advisory lock is acquired', () => {
    it('should_run_every_cleanup_once_in_dependency_order_with_one_cutoff', async () => {
      await expect(createScheduler().runExclusively(now)).resolves.toBe(true);

      expect(calls).toEqual([
        'expired-receipts',
        'expired-openings',
        'expired-attempts',
        'erased-attempts',
        'expired-moderation-evidence',
        'expired-version-media-uses',
        'unreferenced-media',
      ]);
      expect(receipts.run).toHaveBeenCalledWith(now);
      expect(versionMediaUses.run).toHaveBeenCalledWith(now);
      expect(media.run).toHaveBeenCalledWith(now, LEARNING_MEDIA_LIMITS.MAX_CLEANUP_BATCH_SIZE);
    });

    it('should_keep_running_later_cleanups_after_one_fails', async () => {
      openings.run.mockRejectedValue(new Error('database unavailable'));

      await expect(createScheduler().runExclusively(now)).resolves.toBe(true);

      expect(attempts.run).toHaveBeenCalledWith(now);
      expect(media.run).toHaveBeenCalledTimes(1);
    });
  });

  describe('when another instance holds the advisory lock', () => {
    it('should_skip_every_cleanup', async () => {
      transaction.$queryRaw.mockResolvedValue([{ acquired: false }]);

      await expect(createScheduler().runExclusively(now)).resolves.toBe(false);

      expect(calls).toEqual([]);
    });
  });
});
