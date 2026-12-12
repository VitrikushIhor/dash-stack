export const LEARNING_TOPIC_DELETION_CHOICE = {
  KEEP_PRIVATE: 'KEEP_PRIVATE',
  DELETE: 'DELETE',
} as const;

export type LearningTopicDeletionChoice =
  (typeof LEARNING_TOPIC_DELETION_CHOICE)[keyof typeof LEARNING_TOPIC_DELETION_CHOICE];

const TOPIC_DELETION_CHOICES: ReadonlySet<string> = new Set(
  Object.values(LEARNING_TOPIC_DELETION_CHOICE),
);

export function isLearningTopicDeletionChoice(value: string): value is LearningTopicDeletionChoice {
  return TOPIC_DELETION_CHOICES.has(value);
}

export type DeleteLearningTopicCommand = {
  readonly actorUserId: string;
  readonly topicId: string;
  readonly expectedRevision: number;
  readonly choice: LearningTopicDeletionChoice;
  readonly operationId: string;
};
