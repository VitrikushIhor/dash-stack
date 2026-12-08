import type { LearningTestVisibility } from '../../domain/enums/learning-test-visibility';
import type { PublishedLearningTestContent } from '../../domain/tests/learning-test-content.types';
import type { PublishedLearningTopicContent } from '../../domain/topics/learning-topic-content.types';

export type ReviewLearningTopicInput = {
  readonly actorUserId: string;
  readonly topicId: string;
  readonly reason: string | null;
  readonly requestId: string;
};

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
  readonly content: PublishedLearningTopicContent;
  readonly exercises: readonly ReviewedLearningTopicExercise[];
};

export interface LearningTopicModerationReaderPort {
  reviewPublishedTopic(input: ReviewLearningTopicInput): Promise<ReviewedLearningTopic>;
}
