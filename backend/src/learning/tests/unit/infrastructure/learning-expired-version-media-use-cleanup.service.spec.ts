import { Prisma } from '@prisma/client';
import type { PrismaService } from 'nestjs-prisma';
import { LearningExpiredVersionMediaUseCleanupService } from '../../../infrastructure/maintenance/learning-expired-version-media-use-cleanup.service';

describe('LearningExpiredVersionMediaUseCleanupService', () => {
  const queryRaw = jest.fn<
    Promise<Array<{ backlog: boolean }>>,
    [TemplateStringsArray, ...unknown[]]
  >();
  const executeRaw = jest.fn<Promise<number>, [TemplateStringsArray, ...unknown[]]>();
  const prisma = { $queryRaw: queryRaw, $executeRaw: executeRaw } as unknown as PrismaService;
  const now = new Date(Date.now() - 1_000);

  function render(call: [TemplateStringsArray, ...unknown[]] | undefined): {
    sql: string;
    values: unknown[];
  } {
    const [strings, ...values] = call ?? [[] as unknown as TemplateStringsArray];
    const query = Prisma.sql(strings, ...values);
    return { sql: query.sql, values: query.values };
  }

  beforeEach(() => {
    queryRaw.mockReset();
    executeRaw.mockReset();
  });

  it('should_remove_only_version_uses_without_current_or_retained_access', async () => {
    executeRaw.mockResolvedValue(3);
    const service = new LearningExpiredVersionMediaUseCleanupService(prisma);

    await expect(service.runExpiredVersionMediaUseBatch(now, 20)).resolves.toBe(3);

    const { sql, values } = render(executeRaw.mock.calls[0]);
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
    expect(sql).toContain('LIMIT');
    expect(sql).toContain('DELETE FROM "learning_media_uses"');
    expect(sql).not.toContain('DELETE FROM "learning_test_versions"');
    expect(sql).not.toContain('DELETE FROM "learning_topic_versions"');
    expect(values).toContain(now);
    expect(values).toContain(20);
  });

  it('should_probe_expired_version_media_use_backlog_with_the_same_cutoff', async () => {
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningExpiredVersionMediaUseCleanupService(prisma);

    await expect(service.hasExpiredVersionMediaUseBacklog(now)).resolves.toBe(true);

    const { sql, values } = render(queryRaw.mock.calls[0]);
    expect(sql).toContain('"learning_moderation_evidence"');
    expect(values).toContain(now);
  });

  it('should_fail_when_expired_version_media_uses_remain_after_the_bounded_run', async () => {
    executeRaw.mockResolvedValue(0);
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningExpiredVersionMediaUseCleanupService(prisma);

    await expect(service.run(now)).rejects.toThrow(
      'Learning expired version media-use backlog remains after bounded run',
    );
    expect(executeRaw).toHaveBeenCalledTimes(10);
  });

  it('should_reject_invalid_cutoffs_and_unbounded_batches', async () => {
    const service = new LearningExpiredVersionMediaUseCleanupService(prisma);

    await expect(service.runExpiredVersionMediaUseBatch(new Date(Number.NaN), 10)).rejects.toThrow(
      'Invalid Learning version media-use cleanup batch',
    );
    await expect(
      service.runExpiredVersionMediaUseBatch(new Date(Date.now() + 60_000), 10),
    ).rejects.toThrow('Invalid Learning version media-use cleanup batch');
    await expect(service.runExpiredVersionMediaUseBatch(now, 0)).rejects.toThrow(
      'Invalid Learning version media-use cleanup batch',
    );
    await expect(service.runExpiredVersionMediaUseBatch(now, 101)).rejects.toThrow(
      'Invalid Learning version media-use cleanup batch',
    );
    expect(executeRaw).not.toHaveBeenCalled();
  });

  it('should_fail_when_backlog_probe_returns_no_row', async () => {
    queryRaw.mockResolvedValue([]);
    const service = new LearningExpiredVersionMediaUseCleanupService(prisma);

    await expect(service.hasExpiredVersionMediaUseBacklog(now)).rejects.toThrow(
      'Learning expired version media-use backlog query failed',
    );
  });
});
