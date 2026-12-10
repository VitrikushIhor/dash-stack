import { NotFoundException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { extractLearningMaterialAssetIds } from '../../domain/documents/learning-material-document-assets';
import type { LearningMediaRepositoryPort } from '../ports/learning-media.repository.port';
import type { LearningMediaStoragePort } from '../ports/learning-media-storage.port';
import type { ReviewLearningTopicUseCase } from './review-learning-topic.use-case';
import type { ReadableLearningMedia } from './get-learning-media.use-case';

export class GetLearningMediaForModerationUseCase {
  constructor(
    private readonly repository: LearningMediaRepositoryPort,
    private readonly storage: LearningMediaStoragePort,
    private readonly reviewTopic: Pick<ReviewLearningTopicUseCase, 'execute'>,
  ) {}

  async execute(input: {
    readonly assetId: string;
    readonly topicId: string;
    readonly actorUserId: string;
    readonly reason: string | null;
    readonly requestId: string;
  }): Promise<ReadableLearningMedia> {
    const reviewedTopic = await this.reviewTopic.execute({
      actorUserId: input.actorUserId,
      topicId: input.topicId,
      reason: input.reason,
      requestId: input.requestId,
    });
    if (!extractLearningMaterialAssetIds(reviewedTopic.content.materials).includes(input.assetId)) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    }

    const asset = await this.repository.findReadableForModeration({
      assetId: input.assetId,
      topicId: input.topicId,
      versionNumber: reviewedTopic.versionNumber,
    });
    if (asset === null) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    }

    const bytes = await this.storage.read(asset.storageKey);
    if (bytes.length !== asset.byteSize) {
      throw new Error('Stored Learning image size does not match its asset record');
    }
    return { mimeType: asset.mimeType, bytes };
  }
}
