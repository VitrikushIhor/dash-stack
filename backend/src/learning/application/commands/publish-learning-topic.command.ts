export type PublishLearningTopicCommand = {
  readonly topicId: string;
  readonly ticket: string;
  readonly actorUserId: string;
  readonly expectedRevision: number;
};
