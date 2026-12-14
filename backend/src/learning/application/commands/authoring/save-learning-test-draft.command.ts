export type SaveLearningTestDraftCommand = {
  readonly testId: string;
  readonly actorUserId: string;
  readonly expectedRevision: number;
  readonly content: unknown;
};
