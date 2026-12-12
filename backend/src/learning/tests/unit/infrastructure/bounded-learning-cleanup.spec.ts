import {
  LEARNING_CLEANUP_LIMITS,
  type LearningCleanupTarget,
  readCleanupBacklog,
  runBoundedLearningCleanup,
} from '../../../infrastructure/maintenance/bounded-learning-cleanup';

describe('runBoundedLearningCleanup', () => {
  const now = new Date(Date.now() - 1_000);
  const deleteExpiredBatch = jest.fn<Promise<number>, [Date, number]>();
  const hasExpiredBacklog = jest.fn<Promise<boolean>, [Date]>();
  const target: LearningCleanupTarget = { deleteExpiredBatch, hasExpiredBacklog };

  beforeEach(() => {
    deleteExpiredBatch.mockReset();
    hasExpiredBacklog.mockReset();
  });

  it('should_stop_after_a_short_batch_once_no_backlog_remains', async () => {
    deleteExpiredBatch.mockResolvedValueOnce(LEARNING_CLEANUP_LIMITS.BATCH_SIZE);
    deleteExpiredBatch.mockResolvedValueOnce(7);
    hasExpiredBacklog.mockResolvedValue(false);

    await expect(runBoundedLearningCleanup(target, now)).resolves.toBe(
      LEARNING_CLEANUP_LIMITS.BATCH_SIZE + 7,
    );

    expect(deleteExpiredBatch).toHaveBeenCalledTimes(2);
    expect(deleteExpiredBatch).toHaveBeenCalledWith(now, LEARNING_CLEANUP_LIMITS.BATCH_SIZE);
    expect(hasExpiredBacklog).toHaveBeenCalledTimes(1);
  });

  it('should_retry_after_a_short_batch_when_skip_locked_rows_remain', async () => {
    deleteExpiredBatch.mockResolvedValue(0);
    hasExpiredBacklog.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    await expect(runBoundedLearningCleanup(target, now)).resolves.toBe(0);

    expect(deleteExpiredBatch).toHaveBeenCalledTimes(2);
    expect(hasExpiredBacklog).toHaveBeenCalledTimes(2);
  });

  it('should_fail_when_backlog_remains_after_the_bounded_run', async () => {
    deleteExpiredBatch.mockResolvedValue(0);
    hasExpiredBacklog.mockResolvedValue(true);

    await expect(runBoundedLearningCleanup(target, now)).rejects.toThrow(
      'Learning cleanup backlog remains after bounded run',
    );
    expect(deleteExpiredBatch).toHaveBeenCalledTimes(LEARNING_CLEANUP_LIMITS.MAX_BATCHES_PER_RUN);
  });

  it('should_probe_fresh_backlog_after_the_last_batch_clears_prior_contention', async () => {
    for (let index = 1; index < LEARNING_CLEANUP_LIMITS.MAX_BATCHES_PER_RUN; index += 1) {
      deleteExpiredBatch.mockResolvedValueOnce(0);
      hasExpiredBacklog.mockResolvedValueOnce(true);
    }
    deleteExpiredBatch.mockResolvedValueOnce(LEARNING_CLEANUP_LIMITS.BATCH_SIZE);
    hasExpiredBacklog.mockResolvedValueOnce(false);

    await expect(runBoundedLearningCleanup(target, now)).resolves.toBe(
      LEARNING_CLEANUP_LIMITS.BATCH_SIZE,
    );

    expect(deleteExpiredBatch).toHaveBeenCalledTimes(LEARNING_CLEANUP_LIMITS.MAX_BATCHES_PER_RUN);
    expect(hasExpiredBacklog).toHaveBeenCalledTimes(LEARNING_CLEANUP_LIMITS.MAX_BATCHES_PER_RUN);
  });

  it('should_reject_an_invalid_cutoff_before_touching_the_target', async () => {
    await expect(runBoundedLearningCleanup(target, new Date(Number.NaN))).rejects.toThrow(
      'Invalid Learning cleanup batch',
    );
    await expect(runBoundedLearningCleanup(target, new Date(Date.now() + 60_000))).rejects.toThrow(
      'Invalid Learning cleanup batch',
    );
    expect(deleteExpiredBatch).not.toHaveBeenCalled();
  });
});

describe('readCleanupBacklog', () => {
  it('should_fail_when_the_backlog_probe_returns_no_row', () => {
    expect(() => readCleanupBacklog([])).toThrow('Learning cleanup backlog query failed');
  });
});
