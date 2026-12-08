import type { LearningTestVisibility } from '../../domain/enums/learning-test-visibility';
import type { PublishedLearningTestContent } from '../../domain/tests/learning-test-content.types';

export type ReviewLearningTestInput = {
  readonly actorUserId: string;
  readonly testId: string;
  readonly reason: string | null;
  readonly requestId: string;
};

export type ReviewedLearningTest = {
  readonly testId: string;
  readonly versionNumber: number;
  readonly visibility: LearningTestVisibility;
  readonly isRestricted: boolean;
  readonly content: PublishedLearningTestContent;
};

export interface LearningTestModerationReaderPort {
  reviewPublishedTest(input: ReviewLearningTestInput): Promise<ReviewedLearningTest>;
}
