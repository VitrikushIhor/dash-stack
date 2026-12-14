import { NotFoundException } from '../../../../../common/exceptions/domain.exception';
import type { LearningMediaRepositoryPort } from '../../../../application/ports/media/learning-media.repository.port';
import type { LearningMediaStoragePort } from '../../../../application/ports/media/learning-media-storage.port';
import type { ReviewLearningTopicUseCase } from '../../../../application/use-cases/content-moderation/review-learning-topic.use-case';
import { GetLearningMediaForModerationUseCase } from '../../../../application/use-cases/content-moderation/get-learning-media-for-moderation.use-case';

describe('GetLearningMediaForModerationUseCase', () => {
  const bytes = Buffer.from('image');
  const assetId = 'c99c0c07-fbd4-4c6e-b151-1ab3cfcb7627';
  const input = {
    assetId,
    topicId: 'topic-1',
    actorUserId: 'admin-1',
    reason: null,
    requestId: 'a99c0c07-fbd4-4c6e-b151-1ab3cfcb7627',
  };
  const dependencies = () => {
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
    const review: jest.Mocked<Pick<ReviewLearningTopicUseCase, 'execute'>> = { execute: jest.fn() };
    return {
      repository,
      storage,
      review,
      useCase: new GetLearningMediaForModerationUseCase(repository, storage, review),
    };
  };
  const published = {
    topicId: 'topic-1',
    versionNumber: 2,
    visibility: 'PUBLIC' as const,
    isRestricted: false,
    content: {
      schemaVersion: 1 as const,
      title: 'Topic',
      description: '',
      englishLevel: null,
      materials: {
        schemaVersion: 1 as const,
        type: 'doc' as const,
        content: [{ type: 'figure' as const, assetId, caption: '' }],
      },
    },
    exercises: [],
  };

  it('should_return_only_media_referenced_by_the_currently_authorized_published_topic', async () => {
    const { repository, storage, review, useCase } = dependencies();
    review.execute.mockResolvedValue(published);
    repository.findReadableForModeration.mockResolvedValue({
      id: assetId,
      storageKey: 'private/key',
      mimeType: 'image/png',
      byteSize: bytes.length,
      width: 1,
      height: 1,
    });
    await expect(useCase.execute(input)).resolves.toEqual({ mimeType: 'image/png', bytes });
    expect(review.execute).toHaveBeenCalledWith({
      actorUserId: input.actorUserId,
      topicId: input.topicId,
      reason: null,
      requestId: input.requestId,
    });
    expect(repository.findReadableForModeration).toHaveBeenCalledWith({
      assetId,
      topicId: input.topicId,
      versionNumber: 2,
    });
    expect(storage.read).toHaveBeenCalledWith('private/key');
  });

  it('should_not_read_an_asset_absent_from_the_reviewed_publication', async () => {
    const { repository, storage, review, useCase } = dependencies();
    review.execute.mockResolvedValue({
      ...published,
      content: { ...published.content, materials: { ...published.content.materials, content: [] } },
    });
    await expect(useCase.execute(input)).rejects.toThrow(NotFoundException);
    expect(repository.findReadableForModeration).not.toHaveBeenCalled();
    expect(storage.read).not.toHaveBeenCalled();
  });

  it('should_not_read_unready_or_unreferenced_media', async () => {
    const { repository, storage, review, useCase } = dependencies();
    review.execute.mockResolvedValue(published);
    repository.findReadableForModeration.mockResolvedValue(null);
    await expect(useCase.execute(input)).rejects.toThrow(NotFoundException);
    expect(storage.read).not.toHaveBeenCalled();
  });
});
