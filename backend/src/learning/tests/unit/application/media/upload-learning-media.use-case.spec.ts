import type { LearningMediaRepositoryPort } from '../../../../application/ports/media/learning-media.repository.port';
import type { LearningMediaStoragePort } from '../../../../application/ports/media/learning-media-storage.port';
import type { LearningImageProcessorPort } from '../../../../application/ports/media/learning-image-processor.port';
import { UploadLearningMediaUseCase } from '../../../../application/use-cases/media/upload-learning-media.use-case';

describe('UploadLearningMediaUseCase', () => {
  const now = new Date('2026-12-05T10:00:00.000Z');
  const image = {
    bytes: Buffer.from('normalized image'),
    mimeType: 'image/webp' as const,
    width: 12,
    height: 8,
  };
  const command = { actorUserId: 'user-1', bytes: Buffer.from('source image') };

  function dependencies() {
    const repository: jest.Mocked<LearningMediaRepositoryPort> = {
      createUploading: jest.fn().mockResolvedValue(undefined),
      markReady: jest.fn().mockResolvedValue(undefined),
      findReadableOwned: jest.fn(),
      findReadableForModeration: jest.fn(),
    };
    const storage: jest.Mocked<LearningMediaStoragePort> = {
      write: jest.fn().mockResolvedValue(undefined),
      read: jest.fn(),
      delete: jest.fn(),
    };
    const processor: jest.Mocked<LearningImageProcessorPort> = {
      process: jest.fn().mockResolvedValue(image),
    };
    const useCase = new UploadLearningMediaUseCase(
      repository,
      storage,
      processor,
      () => now,
      () => 'asset-uuid',
    );
    return { repository, storage, processor, useCase };
  }

  it('should_create_a_leased_upload_before_writing_private_bytes_and_marking_ready', async () => {
    const { repository, storage, processor, useCase } = dependencies();

    await expect(useCase.execute(command)).resolves.toEqual({
      id: 'asset-uuid',
      mimeType: image.mimeType,
      byteSize: image.bytes.length,
      width: image.width,
      height: image.height,
    });
    expect(processor.process).toHaveBeenCalledWith(command.bytes);
    expect(repository.createUploading).toHaveBeenCalledWith({
      id: 'asset-uuid',
      storageKey: 'files/learning/asset-uuid.webp',
      uploaderUserId: command.actorUserId,
      mimeType: image.mimeType,
      byteSize: image.bytes.length,
      width: image.width,
      height: image.height,
      createdAt: now,
      leaseExpiresAt: new Date('2026-12-06T10:00:00.000Z'),
    });
    expect(storage.write).toHaveBeenCalledWith({
      key: 'files/learning/asset-uuid.webp',
      bytes: image.bytes,
      mimeType: image.mimeType,
    });
    expect(repository.markReady).toHaveBeenCalledWith('asset-uuid');
    expect(repository.createUploading.mock.invocationCallOrder[0]).toBeLessThan(
      storage.write.mock.invocationCallOrder[0],
    );
    expect(storage.write.mock.invocationCallOrder[0]).toBeLessThan(
      repository.markReady.mock.invocationCallOrder[0],
    );
  });

  it('should_leave_a_failed_upload_claimable_for_expired_asset_cleanup', async () => {
    const { repository, storage, useCase } = dependencies();
    storage.write.mockRejectedValue(new Error('storage unavailable'));

    await expect(useCase.execute(command)).rejects.toThrow('storage unavailable');

    expect(repository.createUploading).toHaveBeenCalledTimes(1);
    expect(repository.markReady).not.toHaveBeenCalled();
    expect(storage.delete).toHaveBeenCalledWith('files/learning/asset-uuid.webp');
  });

  it('should_discard_stored_bytes_when_the_asset_cannot_be_marked_ready', async () => {
    const { repository, storage, useCase } = dependencies();
    repository.markReady.mockRejectedValue(new Error('state changed'));
    storage.delete.mockRejectedValue(new Error('delete failed'));

    await expect(useCase.execute(command)).rejects.toThrow('state changed');

    expect(storage.delete).toHaveBeenCalledWith('files/learning/asset-uuid.webp');
  });

  it('should_not_create_an_asset_when_image_processing_rejects_the_input', async () => {
    const { repository, storage, processor, useCase } = dependencies();
    processor.process.mockRejectedValue(new Error('invalid image'));

    await expect(useCase.execute(command)).rejects.toThrow('invalid image');

    expect(repository.createUploading).not.toHaveBeenCalled();
    expect(storage.write).not.toHaveBeenCalled();
  });
});
