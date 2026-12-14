export type CopyPublishedTopicExerciseToTopicCommand = {
  readonly actorUserId: string;
  readonly destinationTopicId: string;
  readonly sourceTopicId: string;
  readonly sourceTopicVersion: number;
  readonly sourceTestId: string;
  readonly expectedDestinationRevision: number;
  readonly operationId: string;
};
