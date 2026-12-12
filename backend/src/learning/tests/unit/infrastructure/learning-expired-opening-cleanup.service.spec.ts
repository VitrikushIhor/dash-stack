import { LEARNING_CLEANUP_LIMITS } from '../../../infrastructure/maintenance/bounded-learning-cleanup';
import { LearningExpiredOpeningCleanupService } from '../../../infrastructure/maintenance/learning-expired-opening-cleanup.service';
import { createLearningCleanupSqlMocks, renderedCleanupSql } from './learning-cleanup-sql-mocks';

describe('LearningExpiredOpeningCleanupService', () => {
  const { prisma, queryRaw, executeRaw, reset } = createLearningCleanupSqlMocks();
  const now = new Date(Date.now() - 1_000);

  beforeEach(() => {
    reset();
  });

  it('should_delete_only_expired_openings_without_attempts_in_a_bounded_batch', async () => {
    executeRaw.mockResolvedValue(4);
    const service = new LearningExpiredOpeningCleanupService(prisma);

    await expect(service.deleteExpiredBatch(now, 25)).resolves.toBe(4);

    const sql = renderedCleanupSql(executeRaw.mock.calls[0]);
    expect(sql.sql).toContain('opening."expires_at" <=');
    expect(sql.sql).toContain('NOT EXISTS');
    expect(sql.sql).toContain('FOR UPDATE OF opening SKIP LOCKED');
    expect(sql.values).toEqual([now, 25]);
  });

  it('should_probe_only_expired_openings_without_attempts', async () => {
    queryRaw.mockResolvedValue([{ backlog: false }]);
    const service = new LearningExpiredOpeningCleanupService(prisma);

    await expect(service.hasExpiredBacklog(now)).resolves.toBe(false);

    const sql = renderedCleanupSql(queryRaw.mock.calls[0]);
    expect(sql.sql).toContain('NOT EXISTS');
    expect(sql.values).toEqual([now]);
  });

  it('should_reject_future_cutoffs_and_unbounded_batches', async () => {
    const service = new LearningExpiredOpeningCleanupService(prisma);

    await expect(service.deleteExpiredBatch(new Date(Date.now() + 60_000), 10)).rejects.toThrow(
      'Invalid Learning cleanup batch',
    );
    await expect(
      service.deleteExpiredBatch(now, LEARNING_CLEANUP_LIMITS.BATCH_SIZE + 1),
    ).rejects.toThrow('Invalid Learning cleanup batch');
    expect(executeRaw).not.toHaveBeenCalled();
  });
});
