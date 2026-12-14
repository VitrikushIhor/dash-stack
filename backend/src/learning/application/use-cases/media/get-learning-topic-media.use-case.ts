import { NotFoundException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type { LearningMediaStoragePort } from '../../ports/media/learning-media-storage.port';
import type { LearningTopicOpeningTicketPort } from '../../ports/player/learning-topic-opening-ticket.port';
import type { LearningTopicMediaRepositoryPort } from '../../ports/media/learning-topic-media.repository.port';
import { readStoredLearningMedia, type ReadableLearningMedia } from './get-learning-media.use-case';

export class GetLearningTopicMediaUseCase {
  constructor(
    private readonly tickets: LearningTopicOpeningTicketPort,
    private readonly repository: LearningTopicMediaRepositoryPort,
    private readonly storage: LearningMediaStoragePort,
  ) {}

  async execute(input: {
    readonly topicId: string;
    readonly assetId: string;
    readonly ticket: string;
  }): Promise<ReadableLearningMedia> {
    const claims = this.tickets.verifyTopicOpeningCapability(
      input.ticket,
      input.topicId,
      Date.now(),
      { allowExpiredForReceiptReplay: true },
    );
    const asset = await this.repository.findReadableInOpenedTopic({
      topicId: input.topicId,
      assetId: input.assetId,
      claims,
    });
    if (asset === null) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    }

    return readStoredLearningMedia(this.storage, asset);
  }
}
