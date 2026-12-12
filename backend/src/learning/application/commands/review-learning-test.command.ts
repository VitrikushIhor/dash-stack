export type ReviewLearningTestCommand = {
  readonly actorUserId: string;
  readonly testId: string;
  readonly reason: string | null;
  readonly requestId: string;
};
