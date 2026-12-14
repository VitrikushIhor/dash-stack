import type { IStorageProvider } from '../../../../../storage/interfaces/storage.interface';
import { LearningMediaStorageAdapter } from '../../../../infrastructure/media/learning-media-storage.adapter';

describe('LearningMediaStorageAdapter', () => {
  it('should_use_the_private_learning_namespace_without_returning_a_public_url', async () => {
    const provider: jest.Mocked<IStorageProvider> = {
      upload: jest.fn().mockResolvedValue({
        key: 'files/learning/asset-1.png',
        url: 'https://private.example.test/asset-1',
        size: 4,
        mimeType: 'image/png',
      }),
      delete: jest.fn(),
      read: jest.fn().mockResolvedValue(Buffer.from('data')),
      getPublicUrl: jest.fn(),
    };
    const adapter = new LearningMediaStorageAdapter(provider);
    const bytes = Buffer.from('data');

    await expect(
      adapter.write({
        key: 'files/learning/asset-1.png',
        bytes,
        mimeType: 'image/png',
      }),
    ).resolves.toBeUndefined();
    expect(provider.upload).toHaveBeenCalledWith({
      key: 'files/learning/asset-1.png',
      buffer: bytes,
      originalName: 'asset-1.png',
      mimeType: 'image/png',
      folder: 'files/learning',
      abortSignal: expect.any(AbortSignal),
    });
  });

  it('should_surface_inconsistent_private_storage_results', async () => {
    const provider: jest.Mocked<IStorageProvider> = {
      upload: jest.fn().mockResolvedValue({
        key: 'files/learning/different.png',
        url: '/private',
        size: 4,
        mimeType: 'image/png',
      }),
      delete: jest.fn(),
      read: jest.fn(),
      getPublicUrl: jest.fn(),
    };
    const adapter = new LearningMediaStorageAdapter(provider);

    await expect(
      adapter.write({
        key: 'files/learning/asset-1.png',
        bytes: Buffer.from('data'),
        mimeType: 'image/png',
      }),
    ).rejects.toThrow('Private storage returned inconsistent Learning image metadata');
  });
});
