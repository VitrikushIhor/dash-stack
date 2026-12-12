export const TOPIC_DELETION_CHOICE = {
  KEEP_PRIVATE: 'KEEP_PRIVATE',
  DELETE: 'DELETE',
} as const

export type TopicDeletionChoice =
  (typeof TOPIC_DELETION_CHOICE)[keyof typeof TOPIC_DELETION_CHOICE]

const TOPIC_DELETION_CHOICES: ReadonlySet<string> = new Set(
  Object.values(TOPIC_DELETION_CHOICE)
)

export function isTopicDeletionChoice(
  value: string
): value is TopicDeletionChoice {
  return TOPIC_DELETION_CHOICES.has(value)
}
