import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';
import type { PublishedLearningTestContent } from '../../../domain/tests/learning-test-content.types';

export type ReviewedLearningTest = {
  readonly testId: string;
  readonly versionNumber: number;
  readonly visibility: LearningTestVisibility;
  readonly isRestricted: boolean;
  readonly content: PublishedLearningTestContent;
};
