export type PreviewLearningTestLineageBlockImpactCommand = {
  readonly actorUserId: string;
  readonly testId: string;
  readonly afterTestId: string | null;
  readonly first: number;
  readonly reason: string | null;
  readonly requestId: string;
};
