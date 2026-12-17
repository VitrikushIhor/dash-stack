import { z } from 'zod'
import { LEARNING_ENGLISH_LEVELS } from '../learning-english-level'
import { LEARNING_TEST_VISIBILITY } from '../learning-test-visibility'
import {
  TOPIC_EXERCISE_REMOVAL_RESULTS,
  TOPIC_EXERCISE_STATUSES,
} from '../learning-topic-exercise'

export const createdTopicSchema = z.object({
  topicId: z.string(),
  revision: z.number().int(),
})

export const savedTopicSchema = z.object({
  topicId: z.string(),
  revision: z.number().int(),
})

export const publicationTicketSchema = z.object({
  ticket: z.string().min(1),
  admissionDeadline: z.number(),
})

export const publishedTopicSchema = z.object({
  topicId: z.string(),
  versionNumber: z.number().int(),
})

export const copiedExerciseSchema = z.object({
  topicId: z.string(),
  testId: z.string(),
  revision: z.number().int(),
})

export const removedExerciseSchema = z.object({
  topicId: z.string(),
  testId: z.string(),
  revision: z.number().int(),
  result: z.enum(TOPIC_EXERCISE_REMOVAL_RESULTS),
})

export const restoredExerciseSchema = z.object({
  topicId: z.string(),
  testId: z.string(),
  revision: z.number().int(),
})

export const changedTopicVisibilitySchema = z.object({
  topicId: z.string(),
  visibility: z.enum(LEARNING_TEST_VISIBILITY),
  accessRevision: z.number().int().nonnegative(),
})

export const deletedTopicSchema = z.object({
  topicId: z.string(),
  deletedAt: z.string().datetime(),
  detachedExerciseCount: z.number().int().nonnegative(),
  deletedExerciseCount: z.number().int().nonnegative(),
})

export const copySourcesPageSchema = z.object({
  items: z.array(
    z.object({
      testId: z.string(),
      snapshot: z.enum(['DRAFT', 'PUBLISHED']),
      revision: z.number().int().nonnegative(),
      title: z.string(),
      description: z.string(),
      englishLevel: z.enum(LEARNING_ENGLISH_LEVELS).nullable(),
      isOwnedByActor: z.boolean(),
    })
  ),
  totalCount: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
})

export const topicDraftResponseSchema = z.object({
  topicId: z.string(),
  revision: z.number().int(),
  accessRevision: z.number().int(),
  visibility: z.enum(LEARNING_TEST_VISIBILITY),
  content: z.unknown(),
  exercises: z.array(
    z.object({
      testId: z.string(),
      title: z.string().nullable(),
      draftPosition: z.number().int().nullable(),
      publishedPosition: z.number().int().nullable(),
      status: z.enum(TOPIC_EXERCISE_STATUSES),
    })
  ),
})
