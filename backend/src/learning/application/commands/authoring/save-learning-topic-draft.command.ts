export type SaveLearningTopicDraftCommand = {
  readonly topicId: string;
  readonly actorUserId: string;
  readonly expectedRevision: number;
  readonly content: unknown;
  readonly exerciseOrder?: readonly string[];
};
