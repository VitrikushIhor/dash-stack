import { LEARNING_CLEANUP_LIMITS } from '../../../infrastructure/maintenance/bounded-learning-cleanup';
import { LearningExpiredModerationEvidenceCleanupService } from '../../../infrastructure/maintenance/learning-expired-moderation-evidence-cleanup.service';
import { LEARNING_MODERATION_CASE_STATE } from '../../../domain/moderation/learning-moderation';
import { createLearningCleanupSqlMocks, renderedCleanupSql } from './learning-cleanup-sql-mocks';

describe('LearningExpiredModerationEvidenceCleanupService', () => {
  const { prisma, queryRaw, executeRaw, reset } = createLearningCleanupSqlMocks();
  const now = new Date(Date.now() - 1_000);

  beforeEach(() => {
    reset();
  });

  it('should_delete_expired_closed_case_evidence_without_active_restrictions', async () => {
    executeRaw.mockResolvedValue(3);
    const service = new LearningExpiredModerationEvidenceCleanupService(prisma);

    await expect(service.deleteExpiredBatch(now, 25)).resolves.toBe(3);

    const sql = renderedCleanupSql(executeRaw.mock.calls[0]);
    expect(sql.sql).toContain('"evidence_expires_at" <=');
    expect(sql.sql).toContain('"learning_test_restrictions"');
    expect(sql.sql).toContain('"learning_topic_restrictions"');
    expect(sql.sql).toContain('FOR UPDATE OF evidence SKIP LOCKED');
    expect(sql.values).toEqual([LEARNING_MODERATION_CASE_STATE.CLOSED, now, 25]);
  });

  it('should_probe_the_same_evidence_predicate_for_backlog', async () => {
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningExpiredModerationEvidenceCleanupService(prisma);

    await expect(service.hasExpiredBacklog(now)).resolves.toBe(true);

    const sql = renderedCleanupSql(queryRaw.mock.calls[0]);
    expect(sql.sql).toContain('"learning_topic_restrictions"');
    expect(sql.values).toEqual([LEARNING_MODERATION_CASE_STATE.CLOSED, now]);
  });

  it('should_reject_future_cutoffs_and_unbounded_batches', async () => {
    const service = new LearningExpiredModerationEvidenceCleanupService(prisma);

    await expect(service.deleteExpiredBatch(new Date(Date.now() + 60_000), 10)).rejects.toThrow(
      'Invalid Learning cleanup batch',
    );
    await expect(
      service.deleteExpiredBatch(now, LEARNING_CLEANUP_LIMITS.BATCH_SIZE + 1),
    ).rejects.toThrow('Invalid Learning cleanup batch');
    expect(executeRaw).not.toHaveBeenCalled();
  });
});
