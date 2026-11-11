export type PublishLearningTestCommand = {
  readonly testId: string;
  readonly ticket: string;
  readonly actorUserId: string;
  readonly expectedRevision: number;
};
