import { LEARNING_CLEANUP_LIMITS } from '../../../infrastructure/maintenance/bounded-learning-cleanup';
import { LearningExpiredAttemptCleanupService } from '../../../infrastructure/maintenance/learning-expired-attempt-cleanup.service';
import { createLearningCleanupSqlMocks, renderedCleanupSql } from './learning-cleanup-sql-mocks';

describe('LearningExpiredAttemptCleanupService', () => {
  const { prisma, queryRaw, executeRaw, reset } = createLearningCleanupSqlMocks();
  const now = new Date(Date.now() - 1_000);

  beforeEach(() => {
    reset();
  });

  it('should_delete_only_expired_attempts_with_expired_openings_in_a_bounded_batch', async () => {
    executeRaw.mockResolvedValue(2);
    const service = new LearningExpiredAttemptCleanupService(prisma);

    await expect(service.deleteExpiredBatch(now, 25)).resolves.toBe(2);

    const sql = renderedCleanupSql(executeRaw.mock.calls[0]);
    expect(sql.sql).toContain('JOIN "learning_test_openings"');
    expect(sql.sql).toContain('attempt."expires_at" <=');
    expect(sql.sql).toContain('opening."expires_at" <=');
    expect(sql.sql).toContain('FOR UPDATE OF attempt SKIP LOCKED');
    expect(sql.values).toEqual([now, now, 25]);
  });

  it('should_probe_only_expired_attempts_whose_openings_are_expired', async () => {
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningExpiredAttemptCleanupService(prisma);

    await expect(service.hasExpiredBacklog(now)).resolves.toBe(true);

    const sql = renderedCleanupSql(queryRaw.mock.calls[0]);
    expect(sql.sql).toContain('JOIN "learning_test_openings"');
    expect(sql.values).toEqual([now, now]);
  });

  it('should_reject_future_cutoffs_and_unbounded_batches', async () => {
    const service = new LearningExpiredAttemptCleanupService(prisma);

    await expect(service.deleteExpiredBatch(new Date(Date.now() + 60_000), 10)).rejects.toThrow(
      'Invalid Learning cleanup batch',
    );
    await expect(service.deleteExpiredBatch(now, 0)).rejects.toThrow(
      'Invalid Learning cleanup batch',
    );
    await expect(
      service.deleteExpiredBatch(now, LEARNING_CLEANUP_LIMITS.BATCH_SIZE + 1),
    ).rejects.toThrow('Invalid Learning cleanup batch');
    expect(executeRaw).not.toHaveBeenCalled();
  });
});
