import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';
import type { PublishedLearningTestContent } from '../../../domain/tests/learning-test-content.types';
import type { LearningTopicDraftContent } from '../../../domain/topics/learning-topic-content.types';

export type ReviewedLearningTopicExercise = {
  readonly testId: string;
  readonly versionNumber: number;
  readonly isRestricted: boolean;
  readonly content: PublishedLearningTestContent;
};

export type ReviewedLearningTopic = {
  readonly topicId: string;
  readonly versionNumber: number;
  readonly visibility: LearningTestVisibility;
  readonly isRestricted: boolean;
  readonly content: LearningTopicDraftContent;
  readonly exercises: readonly ReviewedLearningTopicExercise[];
};
