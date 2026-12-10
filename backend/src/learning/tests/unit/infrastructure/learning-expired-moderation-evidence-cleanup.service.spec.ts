import type { PrismaService } from 'nestjs-prisma';
import { LearningExpiredModerationEvidenceCleanupService } from '../../../infrastructure/maintenance/learning-expired-moderation-evidence-cleanup.service';

describe('LearningExpiredModerationEvidenceCleanupService', () => {
  const queryRaw = jest.fn<
    Promise<Array<{ backlog: boolean }>>,
    [TemplateStringsArray, ...unknown[]]
  >();
  const executeRaw = jest.fn<Promise<number>, [TemplateStringsArray, ...unknown[]]>();
  const prisma = { $queryRaw: queryRaw, $executeRaw: executeRaw } as unknown as PrismaService;
  const now = new Date(Date.now() - 1_000);

  beforeEach(() => {
    queryRaw.mockReset();
    executeRaw.mockReset();
  });

  it('should_delete_only_expired_closed_evidence_without_active_restrictions', async () => {
    executeRaw.mockResolvedValue(2);
    const service = new LearningExpiredModerationEvidenceCleanupService(prisma);

    await expect(service.runExpiredEvidenceBatch(now, 25)).resolves.toBe(2);

    const [query, cutoff, limit] = executeRaw.mock.calls[0] ?? [];
    const sql = query?.join('') ?? '';
    expect(sql).toContain('"state" = \'CLOSED\'');
    expect(sql).toContain('"evidence_expires_at" <=');
    expect(sql).toContain('NOT EXISTS');
    expect(sql).toContain('FOR UPDATE OF evidence SKIP LOCKED');
    expect(cutoff).toBe(now);
    expect(limit).toBe(25);
  });

  it('should_probe_expired_evidence_backlog_using_the_same_cutoff', async () => {
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningExpiredModerationEvidenceCleanupService(prisma);

    await expect(service.hasExpiredEvidenceBacklog(now)).resolves.toBe(true);

    const [query, cutoff] = queryRaw.mock.calls[0] ?? [];
    expect(query?.join('')).toContain('"evidence_expires_at" <=');
    expect(cutoff).toBe(now);
  });

  it('should_retry_after_locked_rows_remain_after_a_short_batch', async () => {
    executeRaw.mockResolvedValue(0);
    queryRaw.mockResolvedValueOnce([{ backlog: true }]).mockResolvedValueOnce([{ backlog: false }]);
    const service = new LearningExpiredModerationEvidenceCleanupService(prisma);

    await expect(service.run(now)).resolves.toBe(0);

    expect(executeRaw).toHaveBeenCalledTimes(2);
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it('should_fail_when_expired_evidence_remains_after_the_bounded_run', async () => {
    executeRaw.mockResolvedValue(0);
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningExpiredModerationEvidenceCleanupService(prisma);

    await expect(service.run(now)).rejects.toThrow(
      'Learning expired moderation evidence backlog remains after bounded run',
    );
    expect(executeRaw).toHaveBeenCalledTimes(10);
  });

  it('should_reject_invalid_cutoffs_and_unbounded_batches', async () => {
    const service = new LearningExpiredModerationEvidenceCleanupService(prisma);

    await expect(service.runExpiredEvidenceBatch(new Date(Number.NaN), 10)).rejects.toThrow(
      'Invalid Learning moderation evidence cleanup batch',
    );
    await expect(
      service.runExpiredEvidenceBatch(new Date(Date.now() + 60_000), 10),
    ).rejects.toThrow('Invalid Learning moderation evidence cleanup batch');
    await expect(service.runExpiredEvidenceBatch(now, 0)).rejects.toThrow(
      'Invalid Learning moderation evidence cleanup batch',
    );
    await expect(service.runExpiredEvidenceBatch(now, 101)).rejects.toThrow(
      'Invalid Learning moderation evidence cleanup batch',
    );
    expect(executeRaw).not.toHaveBeenCalled();
  });

  it('should_fail_when_backlog_probe_returns_no_row', async () => {
    queryRaw.mockResolvedValue([]);
    const service = new LearningExpiredModerationEvidenceCleanupService(prisma);

    await expect(service.hasExpiredEvidenceBacklog(now)).rejects.toThrow(
      'Learning expired moderation evidence backlog query failed',
    );
  });
});
