export type DeletedLearningTopic = {
  readonly topicId: string;
  readonly deletedAt: Date;
  readonly detachedExerciseCount: number;
  readonly deletedExerciseCount: number;
};
