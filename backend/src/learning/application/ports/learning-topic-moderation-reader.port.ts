import type { ReviewLearningTopicCommand } from '../commands/review-learning-topic.command';
import type { ReviewedLearningTopic } from '../dto/reviewed-learning-topic';

export interface LearningTopicModerationReaderPort {
  reviewPublishedTopic(command: ReviewLearningTopicCommand): Promise<ReviewedLearningTopic>;
}
