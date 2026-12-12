import type { ReviewLearningTestCommand } from '../commands/review-learning-test.command';
import type { ReviewedLearningTest } from '../dto/reviewed-learning-test';

export interface LearningTestModerationReaderPort {
  reviewPublishedTest(command: ReviewLearningTestCommand): Promise<ReviewedLearningTest>;
}
