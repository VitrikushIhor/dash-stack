import { testContentSchema, type TestContent } from './test-content.schema'
import { TEST_VISIBILITIES, type TestVisibility } from './test-review.model'
import { topicContentSchema, type TopicContent } from './topic-content.schema'

/** One exercise of a reviewed topic: a full published test, as in the test review (logic map §5). */
export type TopicExercise = {
  /** Position in the topic, from 1 (m06). */
  number: number
  testId: string
  versionNumber: number
  isRestricted: boolean
  content: TestContent
}

/** `reviewLearningTopic` result with the topic and every exercise validated (logic map §5). */
export type TopicReview = {
  topicId: string
  versionNumber: number
  visibility: TestVisibility
  isRestricted: boolean
  content: TopicContent
  exercises: TopicExercise[]
}

export type RawTopicExercise = {
  testId: string
  versionNumber: number
  isRestricted: boolean
  content: unknown
}

export type RawTopicReview = {
  topicId: string
  versionNumber: number
  visibility: string
  isRestricted: boolean
  content: unknown
  exercises: readonly RawTopicExercise[]
}

function isVisibility(value: string): value is TestVisibility {
  return TEST_VISIBILITIES.some((visibility) => visibility === value)
}

function toExercise(raw: RawTopicExercise, index: number): TopicExercise | null {
  const content = testContentSchema.safeParse(raw.content)
  if (!content.success) return null
  return {
    number: index + 1,
    testId: raw.testId,
    versionNumber: raw.versionNumber,
    isRestricted: raw.isRestricted,
    content: content.data,
  }
}

/**
 * Validates the topic and each exercise. `null` when any part is not understood: a review that
 * silently dropped an exercise could hide exactly what a moderator was asked to check.
 */
export function toTopicReview(raw: RawTopicReview): TopicReview | null {
  const content = topicContentSchema.safeParse(raw.content)
  if (!content.success || !isVisibility(raw.visibility)) return null
  const exercises = raw.exercises.map(toExercise)
  if (exercises.some((exercise) => exercise === null)) return null
  return {
    topicId: raw.topicId,
    versionNumber: raw.versionNumber,
    visibility: raw.visibility,
    isRestricted: raw.isRestricted,
    content: content.data,
    exercises: exercises.filter((exercise) => exercise !== null),
  }
}

/** The exercise to open and scroll to from `?exercise=`, if the topic has it (logic map §3). */
export function highlightedExercise(
  exercises: readonly TopicExercise[],
  testId: string | undefined
): TopicExercise | null {
  if (testId === undefined) return null
  return exercises.find((exercise) => exercise.testId === testId) ?? null
}

export const TOPIC_REVIEW_TABS = ['materials', 'exercises'] as const

export type TopicReviewTab = (typeof TOPIC_REVIEW_TABS)[number]
