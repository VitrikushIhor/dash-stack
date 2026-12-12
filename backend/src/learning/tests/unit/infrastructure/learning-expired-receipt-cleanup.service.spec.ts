import { PrismaService } from 'nestjs-prisma';
import { LEARNING_CLEANUP_LIMITS } from '../../../infrastructure/maintenance/bounded-learning-cleanup';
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

    await expect(service.deleteExpiredBatch(now, 25)).resolves.toBe(3);

    const [query, cutoff, limit] = executeRaw.mock.calls[0] ?? [];
    expect(query?.join('')).toContain('"learning_operation_receipts"');
    expect(query?.join('')).toContain('"expires_at" <=');
    expect(query?.join('')).toContain('FOR UPDATE SKIP LOCKED');
    expect(cutoff).toBe(now);
    expect(limit).toBe(25);
  });

  it('should_report_expired_receipt_backlog_for_the_same_cutoff', async () => {
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningExpiredReceiptCleanupService(prisma);

    await expect(service.hasExpiredBacklog(now)).resolves.toBe(true);

    const [query, cutoff] = queryRaw.mock.calls[0] ?? [];
    expect(query?.join('')).toContain('"expires_at" <=');
    expect(cutoff).toBe(now);
  });

  it('should_run_full_batches_until_the_backlog_is_empty', async () => {
    executeRaw.mockResolvedValueOnce(LEARNING_CLEANUP_LIMITS.BATCH_SIZE).mockResolvedValueOnce(2);
    queryRaw.mockResolvedValue([{ backlog: false }]);
    const service = new LearningExpiredReceiptCleanupService(prisma);

    await expect(service.run(now)).resolves.toBe(LEARNING_CLEANUP_LIMITS.BATCH_SIZE + 2);
    expect(executeRaw).toHaveBeenCalledTimes(2);
  });

  it('should_reject_invalid_cutoffs_and_unbounded_batches', async () => {
    const service = new LearningExpiredReceiptCleanupService(prisma);

    await expect(service.deleteExpiredBatch(new Date(Number.NaN), 10)).rejects.toThrow(
      'Invalid Learning cleanup batch',
    );
    await expect(service.deleteExpiredBatch(new Date(Date.now() + 60_000), 10)).rejects.toThrow(
      'Invalid Learning cleanup batch',
    );
    await expect(service.deleteExpiredBatch(now, 0)).rejects.toThrow(
      'Invalid Learning cleanup batch',
    );
    await expect(
      service.deleteExpiredBatch(now, LEARNING_CLEANUP_LIMITS.BATCH_SIZE + 1),
    ).rejects.toThrow('Invalid Learning cleanup batch');
    await expect(service.hasExpiredBacklog(new Date(Number.NaN))).rejects.toThrow(
      'Invalid Learning cleanup batch',
    );
    expect(executeRaw).not.toHaveBeenCalled();
    expect(queryRaw).not.toHaveBeenCalled();
  });
});
