import type { RemoveLearningTopicExerciseCommand } from '../../commands/authoring/remove-learning-topic-exercise.command';
import type { RestoreLearningTopicExerciseCommand } from '../../commands/authoring/restore-learning-topic-exercise.command';

export const LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT = {
  REMOVED_FROM_DRAFT: 'REMOVED_FROM_DRAFT',
  KEPT_PRIVATE: 'KEPT_PRIVATE',
  DELETED: 'DELETED',
} as const;

export type LearningTopicExerciseRemovalResult =
  (typeof LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT)[keyof typeof LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT];

export type RemovedLearningTopicExercise = {
  readonly topicId: string;
  readonly testId: string;
  readonly revision: number;
  readonly result: LearningTopicExerciseRemovalResult;
};

export type RestoredLearningTopicExercise = {
  readonly topicId: string;
  readonly testId: string;
  readonly revision: number;
};

export interface LearningTopicExerciseRemovalRepositoryPort {
  removeFromOwnedTopic(
    input: RemoveLearningTopicExerciseCommand,
  ): Promise<RemovedLearningTopicExercise>;
  restoreToOwnedTopic(
    input: RestoreLearningTopicExerciseCommand,
  ): Promise<RestoredLearningTopicExercise>;
}
