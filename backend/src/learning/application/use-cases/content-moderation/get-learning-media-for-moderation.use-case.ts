import { NotFoundException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { extractLearningMaterialAssetIds } from '../../../domain/documents/learning-material-document-assets';
import type { GetLearningMediaForModerationCommand } from '../../commands/content-moderation/get-learning-media-for-moderation.command';
import type { LearningMediaRepositoryPort } from '../../ports/media/learning-media.repository.port';
import type { LearningMediaStoragePort } from '../../ports/media/learning-media-storage.port';
import {
  type ReadableLearningMedia,
  readStoredLearningMedia,
} from '../media/get-learning-media.use-case';
import type { ReviewLearningTopicUseCase } from './review-learning-topic.use-case';

// Each read goes through the audited topic review, so access checks and the audit trail
// match what the moderator was shown.
export class GetLearningMediaForModerationUseCase {
  constructor(
    private readonly repository: LearningMediaRepositoryPort,
    private readonly storage: LearningMediaStoragePort,
    private readonly reviewTopic: Pick<ReviewLearningTopicUseCase, 'execute'>,
  ) {}

  async execute(command: GetLearningMediaForModerationCommand): Promise<ReadableLearningMedia> {
    const { assetId, topicId, ...review } = command;
    const reviewedTopic = await this.reviewTopic.execute({ ...review, topicId });
    if (!extractLearningMaterialAssetIds(reviewedTopic.content.materials).includes(assetId)) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    }

    const asset = await this.repository.findReadableForModeration({
      assetId,
      topicId,
      versionNumber: reviewedTopic.versionNumber,
    });
    if (asset === null) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    }
    return readStoredLearningMedia(this.storage, asset);
  }
}
