import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';
import type { LearningTopicDraftContent } from '../../../domain/topics/learning-topic-content.types';

export const LEARNING_TOPIC_DRAFT_EXERCISE_STATUS = {
  AVAILABLE: 'AVAILABLE',
  RESTRICTED: 'RESTRICTED',
  DELETED: 'DELETED',
} as const;

export type LearningTopicDraftExerciseStatus =
  (typeof LEARNING_TOPIC_DRAFT_EXERCISE_STATUS)[keyof typeof LEARNING_TOPIC_DRAFT_EXERCISE_STATUS];

export type LearningTopicDraftExerciseView = {
  readonly testId: string;
  readonly title: string | null;
  readonly draftPosition: number | null;
  readonly publishedPosition: number | null;
  readonly status: LearningTopicDraftExerciseStatus;
};

export type LearningTopicDraftView = {
  readonly topicId: string;
  readonly revision: number;
  readonly visibility: LearningTestVisibility;
  readonly accessRevision: number;
  readonly content: LearningTopicDraftContent;
  readonly exercises: readonly LearningTopicDraftExerciseView[];
};
