export type GetLearningMediaForModerationCommand = {
  readonly assetId: string;
  readonly topicId: string;
  readonly actorUserId: string;
  readonly reason: string | null;
  readonly requestId: string;
};

export type LearningModerationMediaLookup = {
  readonly assetId: string;
  readonly topicId: string;
  readonly versionNumber: number;
};
