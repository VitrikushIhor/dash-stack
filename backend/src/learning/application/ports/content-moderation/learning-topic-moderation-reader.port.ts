import type { ReviewLearningTopicCommand } from '../../commands/content-moderation/review-learning-topic.command';
import type { ReviewedLearningTopic } from '../../dto/content-moderation/reviewed-learning-topic';

export interface LearningTopicModerationReaderPort {
  reviewPublishedTopic(command: ReviewLearningTopicCommand): Promise<ReviewedLearningTopic>;
}
