import { LEARNING_CLEANUP_LIMITS } from '../../../../infrastructure/maintenance/bounded-learning-cleanup';
import { LearningExpiredVersionMediaUseCleanupService } from '../../../../infrastructure/maintenance/learning-expired-version-media-use-cleanup.service';
import { LEARNING_MODERATION_CASE_STATE } from '../../../../domain/moderation/learning-moderation';
import { createLearningCleanupSqlMocks, renderedCleanupSql } from '../learning-cleanup-sql-mocks';

describe('LearningExpiredVersionMediaUseCleanupService', () => {
  const { prisma, queryRaw, executeRaw, reset } = createLearningCleanupSqlMocks();
  const now = new Date(Date.now() - 1_000);

  beforeEach(() => {
    reset();
  });

  it('should_remove_only_version_uses_without_current_or_retained_access', async () => {
    executeRaw.mockResolvedValue(3);
    const service = new LearningExpiredVersionMediaUseCleanupService(prisma);

    await expect(service.deleteExpiredBatch(now, 20)).resolves.toBe(3);

    const { sql, values } = renderedCleanupSql(executeRaw.mock.calls[0]);
    expect(sql).toContain('"test_version_id" IS NOT NULL');
    expect(sql).toContain('"topic_version_id" IS NOT NULL');
    expect(sql).toContain('"current_version_id" IS DISTINCT FROM');
    expect(sql).toContain('"learning_test_openings"');
    expect(sql).toContain('"learning_test_attempts"');
    expect(sql).toContain('"learning_topic_version_exercises"');
    expect(sql).toContain('"learning_moderation_evidence"');
    expect(sql).toContain('WITH RECURSIVE "test_lineage_ancestors"');
    expect(sql).toContain('possible_anchor."deleted_at" IS NULL');
    expect(sql).not.toContain('possible_anchor."published_at"');
    expect(sql).toContain('FOR UPDATE OF media_use SKIP LOCKED');
    expect(sql).toContain('DELETE FROM "learning_media_uses"');
    expect(sql).not.toContain('DELETE FROM "learning_test_versions"');
    expect(sql).not.toContain('DELETE FROM "learning_topic_versions"');
    expect(values).toContain(LEARNING_MODERATION_CASE_STATE.OPEN);
    expect(values).toContain(now);
    expect(values.at(-1)).toBe(20);
  });

  it('should_probe_the_same_media_use_predicate_for_backlog', async () => {
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningExpiredVersionMediaUseCleanupService(prisma);

    await expect(service.hasExpiredBacklog(now)).resolves.toBe(true);

    const { sql, values } = renderedCleanupSql(queryRaw.mock.calls[0]);
    expect(sql).toContain('"learning_moderation_evidence"');
    expect(values).toContain(now);
  });

  it('should_reject_future_cutoffs_and_unbounded_batches', async () => {
    const service = new LearningExpiredVersionMediaUseCleanupService(prisma);

    await expect(service.deleteExpiredBatch(new Date(Date.now() + 60_000), 10)).rejects.toThrow(
      'Invalid Learning cleanup batch',
    );
    await expect(
      service.deleteExpiredBatch(now, LEARNING_CLEANUP_LIMITS.BATCH_SIZE + 1),
    ).rejects.toThrow('Invalid Learning cleanup batch');
    expect(executeRaw).not.toHaveBeenCalled();
  });
});
