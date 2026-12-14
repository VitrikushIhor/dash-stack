import { InternalErrorException, NotFoundException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type { LearningMediaRepositoryPort } from '../../ports/media/learning-media.repository.port';
import type { LearningMediaStoragePort } from '../../ports/media/learning-media-storage.port';
import type { LearningMediaAsset } from '../../../domain/topics/learning-media.types';

export type ReadableLearningMedia = {
  readonly mimeType: string;
  readonly bytes: Buffer;
};

export async function readStoredLearningMedia(
  storage: LearningMediaStoragePort,
  asset: LearningMediaAsset,
): Promise<ReadableLearningMedia> {
  const bytes = await storage.read(asset.storageKey);
  if (bytes.length !== asset.byteSize) {
    throw new InternalErrorException(LEARNING_ERRORS.STORED_LEARNING_MEDIA_SIZE_MISMATCH);
  }
  return { mimeType: asset.mimeType, bytes };
}

export class GetLearningMediaUseCase {
  constructor(
    private readonly repository: LearningMediaRepositoryPort,
    private readonly storage: LearningMediaStoragePort,
  ) {}

  async execute(input: {
    readonly assetId: string;
    readonly actorUserId: string;
  }): Promise<ReadableLearningMedia> {
    const asset = await this.repository.findReadableOwned(input);
    if (asset === null) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    }

    return readStoredLearningMedia(this.storage, asset);
  }
}
