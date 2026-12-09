import { PrismaService } from 'nestjs-prisma';
import { LearningExpiredOpeningCleanupService } from '../../../infrastructure/maintenance/learning-expired-opening-cleanup.service';

describe('LearningExpiredOpeningCleanupService', () => {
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

  it('should_delete_only_expired_openings_without_attempts_in_a_bounded_batch', async () => {
    executeRaw.mockResolvedValue(2);
    const service = new LearningExpiredOpeningCleanupService(prisma);

    await expect(service.runExpiredOpeningsBatch(now, 25)).resolves.toBe(2);

    const [query, cutoff, limit] = executeRaw.mock.calls[0] ?? [];
    expect(query?.join('')).toContain('"expires_at" <=');
    expect(query?.join('')).toContain('NOT EXISTS');
    expect(query?.join('')).toContain('"learning_test_attempts"');
    expect(query?.join('')).toContain('FOR UPDATE OF opening SKIP LOCKED');
    expect(cutoff).toBe(now);
    expect(limit).toBe(25);
  });

  it('should_probe_only_expired_openings_without_attempts', async () => {
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningExpiredOpeningCleanupService(prisma);

    await expect(service.hasExpiredOpeningBacklog(now)).resolves.toBe(true);

    const [query, cutoff] = queryRaw.mock.calls[0] ?? [];
    expect(query?.join('')).toContain('NOT EXISTS');
    expect(query?.join('')).toContain('"learning_test_attempts"');
    expect(cutoff).toBe(now);
  });

  it('should_retry_after_a_short_batch_when_locked_expired_openings_remain', async () => {
    executeRaw.mockResolvedValue(0);
    queryRaw.mockResolvedValueOnce([{ backlog: true }]).mockResolvedValueOnce([{ backlog: false }]);
    const service = new LearningExpiredOpeningCleanupService(prisma);

    await expect(service.run(now)).resolves.toBe(0);

    expect(executeRaw).toHaveBeenCalledTimes(2);
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it('should_fail_when_expired_openings_remain_after_the_bounded_run', async () => {
    executeRaw.mockResolvedValue(0);
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningExpiredOpeningCleanupService(prisma);

    await expect(service.run(now)).rejects.toThrow(
      'Learning expired opening backlog remains after bounded run',
    );
    expect(executeRaw).toHaveBeenCalledTimes(10);
  });

  it('should_reject_future_cutoffs_and_unbounded_batches', async () => {
    const service = new LearningExpiredOpeningCleanupService(prisma);

    await expect(
      service.runExpiredOpeningsBatch(new Date(Date.now() + 60_000), 10),
    ).rejects.toThrow('Invalid Learning opening cleanup batch');
    await expect(service.runExpiredOpeningsBatch(now, 0)).rejects.toThrow(
      'Invalid Learning opening cleanup batch',
    );
    await expect(service.runExpiredOpeningsBatch(now, 101)).rejects.toThrow(
      'Invalid Learning opening cleanup batch',
    );
    expect(executeRaw).not.toHaveBeenCalled();
  });

  it('should_fail_when_backlog_probe_returns_no_row', async () => {
    queryRaw.mockResolvedValue([]);
    const service = new LearningExpiredOpeningCleanupService(prisma);

    await expect(service.hasExpiredOpeningBacklog(now)).rejects.toThrow(
      'Learning expired opening backlog query failed',
    );
  });
});
