export const TOPIC_EXERCISE_STATUS = {
  AVAILABLE: 'AVAILABLE',
  RESTRICTED: 'RESTRICTED',
  DELETED: 'DELETED',
} as const

export type TopicExerciseStatus =
  (typeof TOPIC_EXERCISE_STATUS)[keyof typeof TOPIC_EXERCISE_STATUS]

export const TOPIC_EXERCISE_STATUSES = Object.values(TOPIC_EXERCISE_STATUS)

export const TOPIC_EXERCISE_REMOVAL = {
  DELETE: 'DELETE',
  KEEP_PRIVATE: 'KEEP_PRIVATE',
} as const

export type TopicExerciseRemovalChoice =
  (typeof TOPIC_EXERCISE_REMOVAL)[keyof typeof TOPIC_EXERCISE_REMOVAL]

export const TOPIC_EXERCISE_REMOVAL_RESULT = {
  DELETED: 'DELETED',
  KEPT_PRIVATE: 'KEPT_PRIVATE',
  REMOVED_FROM_DRAFT: 'REMOVED_FROM_DRAFT',
} as const

export type TopicExerciseRemovalResult =
  (typeof TOPIC_EXERCISE_REMOVAL_RESULT)[keyof typeof TOPIC_EXERCISE_REMOVAL_RESULT]

export const TOPIC_EXERCISE_REMOVAL_RESULTS = Object.values(
  TOPIC_EXERCISE_REMOVAL_RESULT
)

export type TopicExerciseState = {
  readonly status: TopicExerciseStatus
  readonly draftPosition: number | null
  readonly publishedPosition: number | null
}

// How an exercise leaves the topic draft: a published exercise stays in the live topic
// until the next publish, a never-published copy is kept private or deleted, and a
// restricted never-published copy can only be deleted.
export const TOPIC_EXERCISE_REMOVAL_KIND = {
  PUBLISHED: 'PUBLISHED',
  RESTRICTED_COPY: 'RESTRICTED_COPY',
  COPY: 'COPY',
} as const

export type TopicExerciseRemovalKind =
  (typeof TOPIC_EXERCISE_REMOVAL_KIND)[keyof typeof TOPIC_EXERCISE_REMOVAL_KIND]

export function isPublishedTopicExercise(
  exercise: TopicExerciseState
): boolean {
  return exercise.publishedPosition !== null
}

export function isPendingTopicExerciseRemoval(
  exercise: TopicExerciseState
): boolean {
  return exercise.draftPosition === null && isPublishedTopicExercise(exercise)
}

// Only an available exercise that left the draft but is still in the live
// publication can go back into the draft.
export function canRestoreTopicExercise(exercise: TopicExerciseState): boolean {
  return (
    isPendingTopicExerciseRemoval(exercise) &&
    exercise.status === TOPIC_EXERCISE_STATUS.AVAILABLE
  )
}

export function topicExerciseRemovalKind(
  exercise: TopicExerciseState
): TopicExerciseRemovalKind {
  if (isPublishedTopicExercise(exercise))
    return TOPIC_EXERCISE_REMOVAL_KIND.PUBLISHED
  if (exercise.status === TOPIC_EXERCISE_STATUS.RESTRICTED)
    return TOPIC_EXERCISE_REMOVAL_KIND.RESTRICTED_COPY
  return TOPIC_EXERCISE_REMOVAL_KIND.COPY
}

export function canRemoveTopicExercise(
  exercise: TopicExerciseState,
  choice: TopicExerciseRemovalChoice
): boolean {
  if (exercise.status === TOPIC_EXERCISE_STATUS.DELETED) return false
  const kind = topicExerciseRemovalKind(exercise)
  if (kind !== TOPIC_EXERCISE_REMOVAL_KIND.RESTRICTED_COPY) return true
  return choice === TOPIC_EXERCISE_REMOVAL.DELETE
}

type RemovalConfirmationCopy = {
  readonly title: string
  readonly description: string
}

const REMOVAL_CONFIRMATION_COPY = {
  RESTRICTED_COPY: {
    title: 'Delete restricted test?',
    description:
      'This removes the restricted test from the topic and your library without opening its content or changing its moderation restriction or evidence.',
  },
  PUBLISHED: {
    title: 'Remove exercise from the draft?',
    description:
      'The current published topic keeps showing this exercise. It becomes private only after you publish the topic without it.',
  },
  DELETE_COPY: {
    title: 'Delete this exercise copy?',
    description:
      'This removes the never-published copy from the topic and deletes it from your library. Its source and other independent copies remain unchanged.',
  },
  KEEP_COPY_PRIVATE: {
    title: 'Keep this exercise as a private test?',
    description:
      'This removes the never-published copy from the topic and keeps it as a private test in your library. Its source and other independent copies remain unchanged.',
  },
} as const satisfies Record<string, RemovalConfirmationCopy>

export function topicExerciseRemovalCopy(
  exercise: TopicExerciseState,
  choice: TopicExerciseRemovalChoice
): RemovalConfirmationCopy {
  const kind = topicExerciseRemovalKind(exercise)
  if (kind !== TOPIC_EXERCISE_REMOVAL_KIND.COPY)
    return REMOVAL_CONFIRMATION_COPY[kind]
  return choice === TOPIC_EXERCISE_REMOVAL.DELETE
    ? REMOVAL_CONFIRMATION_COPY.DELETE_COPY
    : REMOVAL_CONFIRMATION_COPY.KEEP_COPY_PRIVATE
}

const STATUS_LABEL = {
  AVAILABLE: 'Available',
  RESTRICTED: 'Restricted',
  DELETED: 'Deleted',
} as const satisfies Record<TopicExerciseStatus, string>

export function topicExerciseStatusLabel(exercise: TopicExerciseState): string {
  if (!isPendingTopicExerciseRemoval(exercise))
    return STATUS_LABEL[exercise.status]
  return exercise.status === TOPIC_EXERCISE_STATUS.RESTRICTED
    ? 'Pending removal · Restricted'
    : 'Pending removal'
}
