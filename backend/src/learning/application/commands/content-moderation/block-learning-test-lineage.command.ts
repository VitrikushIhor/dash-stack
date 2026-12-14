export type BlockLearningTestLineageCommand = {
  readonly actorUserId: string;
  readonly testId: string;
  readonly expectedScopeRevision: number;
  readonly reason: string;
  readonly idempotencyKey: string;
  readonly requestId: string;
};

export type BlockLearningTestLineageRequest = BlockLearningTestLineageCommand & {
  readonly confirmation: string;
};
