import type { LearningOperationTicketClaims } from '../learning-operation-ticket.port';
import type { PublishLearningTopicCommand } from '../../commands/authoring/publish-learning-topic.command';

export type PublishedLearningTopic = {
  readonly topicId: string;
  readonly versionNumber: number;
};

export type PublishLearningTopicInput = Omit<PublishLearningTopicCommand, 'ticket'> & {
  readonly claims: LearningOperationTicketClaims;
};

export interface LearningTopicPublicationRepositoryPort {
  publishOwnedTopic(input: PublishLearningTopicInput): Promise<PublishedLearningTopic>;
}
