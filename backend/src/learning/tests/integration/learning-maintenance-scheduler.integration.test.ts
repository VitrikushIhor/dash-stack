import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import type { LearningAttemptRetentionService } from '../../infrastructure/maintenance/learning-attempt-retention.service';
import type { LearningExpiredAttemptCleanupService } from '../../infrastructure/maintenance/learning-expired-attempt-cleanup.service';
import type { LearningExpiredModerationEvidenceCleanupService } from '../../infrastructure/maintenance/learning-expired-moderation-evidence-cleanup.service';
import type { LearningExpiredOpeningCleanupService } from '../../infrastructure/maintenance/learning-expired-opening-cleanup.service';
import type { LearningExpiredReceiptCleanupService } from '../../infrastructure/maintenance/learning-expired-receipt-cleanup.service';
import type { LearningExpiredVersionMediaUseCleanupService } from '../../infrastructure/maintenance/learning-expired-version-media-use-cleanup.service';
import { LearningMaintenanceScheduler } from '../../infrastructure/maintenance/learning-maintenance.scheduler';
import type { LearningMediaCleanupService } from '../../infrastructure/maintenance/learning-media-cleanup.service';

const databaseUrl = requireLearningTestDatabaseUrl('Learning maintenance scheduler');

describe('Learning maintenance scheduler PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
  }, 60_000);

  afterAll(async () => database?.close());

  function createScheduler(receiptCleanup: () => Promise<number>): LearningMaintenanceScheduler {
    const idle = { run: () => Promise.resolve(0) };
    return new LearningMaintenanceScheduler(
      prisma,
      { run: receiptCleanup } as unknown as LearningExpiredReceiptCleanupService,
      idle as unknown as LearningExpiredOpeningCleanupService,
      idle as unknown as LearningExpiredAttemptCleanupService,
      {
        run: () => Promise.resolve(0),
        hasErasedPayloadBacklog: () => Promise.resolve(false),
      } as unknown as LearningAttemptRetentionService,
      idle as unknown as LearningExpiredModerationEvidenceCleanupService,
      idle as unknown as LearningExpiredVersionMediaUseCleanupService,
      { run: () => Promise.resolve({ deleted: 0 }) } as unknown as LearningMediaCleanupService,
    );
  }

  it('should_let_only_one_of_two_concurrent_instances_run_and_release_the_lock_after', async () => {
    const now = new Date(Date.now() - 1_000);
    let releaseFirstRun: () => void = () => undefined;
    let markFirstRunStarted: () => void = () => undefined;
    const firstRunStarted = new Promise<void>((resolve) => {
      markFirstRunStarted = resolve;
    });
    const firstRunBlocked = new Promise<number>((resolve) => {
      releaseFirstRun = () => resolve(0);
    });
    const first = createScheduler(() => {
      markFirstRunStarted();
      return firstRunBlocked;
    });
    const second = createScheduler(() => Promise.resolve(0));

    const firstOutcome = first.runExclusively(now);
    await firstRunStarted;
    await expect(second.runExclusively(now)).resolves.toBe(false);
    releaseFirstRun();
    await expect(firstOutcome).resolves.toBe(true);

    await expect(second.runExclusively(now)).resolves.toBe(true);
  });
});
