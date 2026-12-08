export const LEARNING_TOPIC_DELETION_CHOICE = {
  KEEP_PRIVATE: 'KEEP_PRIVATE',
  DELETE: 'DELETE',
} as const;

export type LearningTopicDeletionChoice =
  (typeof LEARNING_TOPIC_DELETION_CHOICE)[keyof typeof LEARNING_TOPIC_DELETION_CHOICE];

export type DeleteLearningTopicCommand = {
  readonly actorUserId: string;
  readonly topicId: string;
  readonly expectedRevision: number;
  readonly choice: LearningTopicDeletionChoice;
  readonly operationId: string;
};
