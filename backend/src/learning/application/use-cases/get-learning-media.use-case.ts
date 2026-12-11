import { InternalErrorException, NotFoundException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type { LearningMediaRepositoryPort } from '../ports/learning-media.repository.port';
import type { LearningMediaStoragePort } from '../ports/learning-media-storage.port';

export type ReadableLearningMedia = {
  readonly mimeType: string;
  readonly bytes: Buffer;
};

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

    const bytes = await this.storage.read(asset.storageKey);
    if (bytes.length !== asset.byteSize) {
      throw new InternalErrorException(LEARNING_ERRORS.STORED_LEARNING_MEDIA_SIZE_MISMATCH);
    }

    return { mimeType: asset.mimeType, bytes };
  }
}
