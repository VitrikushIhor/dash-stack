export type RestoreLearningTopicExerciseCommand = {
  readonly actorUserId: string;
  readonly topicId: string;
  readonly testId: string;
  readonly expectedRevision: number;
  readonly operationId: string;
};
