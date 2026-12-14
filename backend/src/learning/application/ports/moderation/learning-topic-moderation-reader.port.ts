import type { ReviewLearningTopicCommand } from '../../commands/moderation/review-learning-topic.command';
import type { ReviewedLearningTopic } from '../../dto/moderation/reviewed-learning-topic';

export interface LearningTopicModerationReaderPort {
  reviewPublishedTopic(command: ReviewLearningTopicCommand): Promise<ReviewedLearningTopic>;
}
