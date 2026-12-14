import type { ReviewLearningTestCommand } from '../../commands/moderation/review-learning-test.command';
import type { ReviewedLearningTest } from '../../dto/moderation/reviewed-learning-test';

export interface LearningTestModerationReaderPort {
  reviewPublishedTest(command: ReviewLearningTestCommand): Promise<ReviewedLearningTest>;
}
