import { PrismaService } from 'nestjs-prisma';
import { LearningExpiredReceiptCleanupService } from '../../../infrastructure/maintenance/learning-expired-receipt-cleanup.service';

describe('LearningExpiredReceiptCleanupService', () => {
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

  it('should_delete_only_expired_receipts_in_a_bounded_skip_locked_batch', async () => {
    executeRaw.mockResolvedValue(3);
    const service = new LearningExpiredReceiptCleanupService(prisma);

    await expect(service.runExpiredReceiptsBatch(now, 25)).resolves.toBe(3);

    const [query, cutoff, limit] = executeRaw.mock.calls[0] ?? [];
    expect(query?.join('')).toContain('"expires_at" <=');
    expect(query?.join('')).toContain('FOR UPDATE SKIP LOCKED');
    expect(cutoff).toBe(now);
    expect(limit).toBe(25);
  });

  it('should_report_expired_receipt_backlog_for_the_same_cutoff', async () => {
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningExpiredReceiptCleanupService(prisma);

    await expect(service.hasExpiredReceiptBacklog(now)).resolves.toBe(true);

    const [query, cutoff] = queryRaw.mock.calls[0] ?? [];
    expect(query?.join('')).toContain('"expires_at" <=');
    expect(cutoff).toBe(now);
  });

  it('should_retry_after_a_short_batch_when_skip_locked_receipts_remain', async () => {
    executeRaw.mockResolvedValue(0);
    queryRaw.mockResolvedValueOnce([{ backlog: true }]).mockResolvedValueOnce([{ backlog: false }]);
    const service = new LearningExpiredReceiptCleanupService(prisma);

    await expect(service.run(now)).resolves.toBe(0);

    expect(executeRaw).toHaveBeenCalledTimes(2);
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it('should_fail_when_expired_receipts_remain_after_the_bounded_run', async () => {
    executeRaw.mockResolvedValue(0);
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningExpiredReceiptCleanupService(prisma);

    await expect(service.run(now)).rejects.toThrow(
      'Learning expired receipt backlog remains after bounded run',
    );
    expect(executeRaw).toHaveBeenCalledTimes(10);
  });

  it('should_probe_fresh_backlog_after_the_last_batch_clears_prior_contention', async () => {
    for (let index = 0; index < 9; index += 1) {
      executeRaw.mockResolvedValueOnce(0);
      queryRaw.mockResolvedValueOnce([{ backlog: true }]);
    }
    executeRaw.mockResolvedValueOnce(100);
    queryRaw.mockResolvedValueOnce([{ backlog: false }]);
    const service = new LearningExpiredReceiptCleanupService(prisma);

    await expect(service.run(now)).resolves.toBe(100);

    expect(executeRaw).toHaveBeenCalledTimes(10);
    expect(queryRaw).toHaveBeenCalledTimes(10);
  });

  it('should_reject_invalid_cutoffs_and_unbounded_batches', async () => {
    const service = new LearningExpiredReceiptCleanupService(prisma);

    await expect(service.runExpiredReceiptsBatch(new Date(Number.NaN), 10)).rejects.toThrow(
      'Invalid Learning receipt cleanup batch',
    );
    await expect(
      service.runExpiredReceiptsBatch(new Date(Date.now() + 60_000), 10),
    ).rejects.toThrow('Invalid Learning receipt cleanup batch');
    await expect(service.runExpiredReceiptsBatch(now, 0)).rejects.toThrow(
      'Invalid Learning receipt cleanup batch',
    );
    await expect(service.runExpiredReceiptsBatch(now, 101)).rejects.toThrow(
      'Invalid Learning receipt cleanup batch',
    );
    expect(executeRaw).not.toHaveBeenCalled();
  });

  it('should_fail_when_backlog_probe_returns_no_row', async () => {
    queryRaw.mockResolvedValue([]);
    const service = new LearningExpiredReceiptCleanupService(prisma);

    await expect(service.hasExpiredReceiptBacklog(now)).rejects.toThrow(
      'Learning expired receipt backlog query failed',
    );
  });
});
