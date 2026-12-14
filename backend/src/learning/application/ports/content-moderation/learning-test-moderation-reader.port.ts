import type { ReviewLearningTestCommand } from '../../commands/content-moderation/review-learning-test.command';
import type { ReviewedLearningTest } from '../../dto/content-moderation/reviewed-learning-test';

export interface LearningTestModerationReaderPort {
  reviewPublishedTest(command: ReviewLearningTestCommand): Promise<ReviewedLearningTest>;
}
