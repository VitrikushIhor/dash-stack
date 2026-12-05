export const LEARNING_TOPIC_EXERCISE_REMOVAL = {
  KEEP_PRIVATE: 'KEEP_PRIVATE',
  DELETE: 'DELETE',
} as const;

export type LearningTopicExerciseRemovalChoice =
  (typeof LEARNING_TOPIC_EXERCISE_REMOVAL)[keyof typeof LEARNING_TOPIC_EXERCISE_REMOVAL];

export type RemoveLearningTopicExerciseCommand = {
  readonly actorUserId: string;
  readonly topicId: string;
  readonly testId: string;
  readonly expectedRevision: number;
  readonly choice: LearningTopicExerciseRemovalChoice;
  readonly operationId: string;
};
