import { NotFoundException } from '../../../../../common/exceptions/domain.exception';
import type { LearningMediaRepositoryPort } from '../../../../application/ports/media/learning-media.repository.port';
import type { LearningMediaStoragePort } from '../../../../application/ports/media/learning-media-storage.port';
import { GetLearningMediaUseCase } from '../../../../application/use-cases/media/get-learning-media.use-case';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';

describe('GetLearningMediaUseCase', () => {
  const input = { assetId: 'asset-1', actorUserId: 'user-1' };
  const bytes = Buffer.from('private image');

  function dependencies() {
    const repository: jest.Mocked<LearningMediaRepositoryPort> = {
      createUploading: jest.fn(),
      markReady: jest.fn(),
      findReadableOwned: jest.fn(),
      findReadableForModeration: jest.fn(),
    };
    const storage: jest.Mocked<LearningMediaStoragePort> = {
      write: jest.fn(),
      read: jest.fn().mockResolvedValue(bytes),
      delete: jest.fn(),
    };
    return { repository, storage, useCase: new GetLearningMediaUseCase(repository, storage) };
  }

  it('should_read_a_ready_private_asset_only_after_repository_authorization', async () => {
    const { repository, storage, useCase } = dependencies();
    repository.findReadableOwned.mockResolvedValue({
      id: input.assetId,
      storageKey: 'files/learning/asset-1.png',
      mimeType: 'image/png',
      byteSize: bytes.length,
      width: 2,
      height: 2,
    });

    await expect(useCase.execute(input)).resolves.toEqual({ mimeType: 'image/png', bytes });
    expect(repository.findReadableOwned).toHaveBeenCalledWith(input);
    expect(storage.read).toHaveBeenCalledWith('files/learning/asset-1.png');
  });

  it('should_hide_missing_unowned_or_nonready_assets_without_reading_storage', async () => {
    const { repository, storage, useCase } = dependencies();
    repository.findReadableOwned.mockResolvedValue(null);

    await expect(useCase.execute(input)).rejects.toThrow(NotFoundException);
    await expect(useCase.execute(input)).rejects.toThrow(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    expect(storage.read).not.toHaveBeenCalled();
  });

  it('should_fail_when_private_storage_returns_bytes_that_disagree_with_the_asset_record', async () => {
    const { repository, useCase } = dependencies();
    repository.findReadableOwned.mockResolvedValue({
      id: input.assetId,
      storageKey: 'files/learning/asset-1.png',
      mimeType: 'image/png',
      byteSize: bytes.length + 1,
      width: 2,
      height: 2,
    });

    await expect(useCase.execute(input)).rejects.toThrow(
      'Stored Learning image size does not match its asset record',
    );
  });
});
