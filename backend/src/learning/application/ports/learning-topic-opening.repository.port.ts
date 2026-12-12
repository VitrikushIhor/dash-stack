import type { OpenLearningTopicInput } from '../commands/open-learning-topic.command';
import type { OpenedLearningTopic } from '../dto/opened-learning-topic';

export interface LearningTopicOpeningRepositoryPort {
  openPublishedTopic(input: OpenLearningTopicInput): Promise<OpenedLearningTopic>;
}
