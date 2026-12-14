import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { LEARNING_MEDIA_LIMITS } from '../../../../domain/topics/learning-media.types';
import { LearningMediaCleanupService } from '../../../../infrastructure/maintenance/learning-media-cleanup.service';
import type { LearningMediaStoragePort } from '../../../../application/ports/media/learning-media-storage.port';
import type { LearningMediaCleanupRepositoryPort } from '../../../../application/ports/media/learning-media-cleanup.repository.port';

describe('LearningMediaCleanupService', () => {
  const before = new Date('2026-12-05T12:00:00.000Z');
  let repository: jest.Mocked<LearningMediaCleanupRepositoryPort>;
  let storage: jest.Mocked<LearningMediaStoragePort>;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-05T13:00:00.000Z'));
    repository = {
      claimExpiredUnreferenced: jest.fn().mockResolvedValue([
        { id: 'asset-1', storageKey: 'files/learning/asset-1.webp' },
        { id: 'asset-2', storageKey: 'files/learning/asset-2.png' },
      ]),
      deleteClaimed: jest.fn().mockResolvedValue(undefined),
    };
    storage = {
      write: jest.fn().mockResolvedValue(undefined),
      read: jest.fn().mockResolvedValue(Buffer.from('image')),
      delete: jest.fn().mockResolvedValue(undefined),
    };
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should_delete_storage_before_removing_expired_unreferenced_asset_records', async () => {
    const service = new LearningMediaCleanupService(repository, storage);

    await expect(service.run(before, 50)).resolves.toEqual({ attempted: 2, deleted: 2 });

    expect(repository.claimExpiredUnreferenced).toHaveBeenCalledWith(before, expect.any(Date), 50);
    expect(storage.delete).toHaveBeenNthCalledWith(1, 'files/learning/asset-1.webp');
    expect(repository.deleteClaimed).toHaveBeenNthCalledWith(
      1,
      'asset-1',
      new Date('2026-12-05T13:00:00.000Z'),
    );
    expect(storage.delete.mock.invocationCallOrder[0]).toBeLessThan(
      repository.deleteClaimed.mock.invocationCallOrder[0],
    );
  });

  it('should_keep_failed_asset_claimed_and_continue_other_assets', async () => {
    storage.delete.mockRejectedValueOnce(new Error('storage unavailable'));
    const service = new LearningMediaCleanupService(repository, storage);

    await expect(service.run(before, 50)).rejects.toMatchObject({
      attempted: 2,
      deleted: 1,
      failed: 1,
    });

    expect(repository.deleteClaimed).toHaveBeenCalledTimes(1);
    expect(repository.deleteClaimed).toHaveBeenCalledWith(
      'asset-2',
      new Date('2026-12-05T13:00:00.000Z'),
    );
    expect(storage.delete).toHaveBeenCalledTimes(2);
  });

  it('should_retry_finalization_after_idempotent_storage_deletion', async () => {
    repository.claimExpiredUnreferenced
      .mockResolvedValueOnce([{ id: 'asset-1', storageKey: 'files/learning/asset-1.webp' }])
      .mockResolvedValueOnce([{ id: 'asset-1', storageKey: 'files/learning/asset-1.webp' }]);
    repository.deleteClaimed
      .mockRejectedValueOnce(new Error('database unavailable'))
      .mockResolvedValueOnce(undefined);
    const service = new LearningMediaCleanupService(repository, storage);

    await expect(service.run(before, 50)).rejects.toMatchObject({ failed: 1 });
    jest.setSystemTime(new Date('2026-12-05T14:00:00.000Z'));
    await expect(service.run(before, 50)).resolves.toEqual({ attempted: 1, deleted: 1 });

    expect(storage.delete).toHaveBeenCalledTimes(2);
    expect(repository.deleteClaimed).toHaveBeenCalledTimes(2);
  });

  it('should_reject_invalid_cleanup_batch_before_claiming_assets', async () => {
    const service = new LearningMediaCleanupService(repository, storage);

    await expect(service.run(new Date(Number.NaN), 50)).rejects.toThrow(
      LEARNING_ERRORS.INVALID_MEDIA_CLEANUP_BATCH,
    );
    await expect(
      service.run(before, LEARNING_MEDIA_LIMITS.MAX_CLEANUP_BATCH_SIZE + 1),
    ).rejects.toThrow(LEARNING_ERRORS.INVALID_MEDIA_CLEANUP_BATCH);

    expect(repository.claimExpiredUnreferenced).not.toHaveBeenCalled();
  });
});
