import type { OpenLearningTopicInput } from '../../commands/player/open-learning-topic.command';
import type { OpenedLearningTopic } from '../../dto/player/opened-learning-topic';

export interface LearningTopicOpeningRepositoryPort {
  openPublishedTopic(input: OpenLearningTopicInput): Promise<OpenedLearningTopic>;
}
