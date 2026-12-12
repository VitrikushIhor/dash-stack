export type ReviewLearningTopicCommand = {
  readonly actorUserId: string;
  readonly topicId: string;
  readonly reason: string | null;
  readonly requestId: string;
};
