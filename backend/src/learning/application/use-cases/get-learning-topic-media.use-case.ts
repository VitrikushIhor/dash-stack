import { NotFoundException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type { LearningMediaStoragePort } from '../ports/learning-media-storage.port';
import type { LearningTopicOpeningTicketPort } from '../ports/learning-topic-opening-ticket.port';
import type { LearningTopicMediaRepositoryPort } from '../ports/learning-topic-media.repository.port';

export type ReadableLearningTopicMedia = {
  readonly mimeType: string;
  readonly bytes: Buffer;
};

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
  }): Promise<ReadableLearningTopicMedia> {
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

    const bytes = await this.storage.read(asset.storageKey);
    if (bytes.length !== asset.byteSize) {
      throw new Error('Stored Learning image size does not match its asset record');
    }

    return { mimeType: asset.mimeType, bytes };
  }
}
