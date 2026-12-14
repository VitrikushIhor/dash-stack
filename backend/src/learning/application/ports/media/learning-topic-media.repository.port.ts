import type { LearningOperationTicketClaims } from '../learning-operation-ticket.port';
import type { LearningMediaAsset } from '../../../domain/topics/learning-media.types';

export interface LearningTopicMediaRepositoryPort {
  findReadableInOpenedTopic(input: {
    readonly topicId: string;
    readonly assetId: string;
    readonly claims: LearningOperationTicketClaims;
  }): Promise<LearningMediaAsset | null>;
}
