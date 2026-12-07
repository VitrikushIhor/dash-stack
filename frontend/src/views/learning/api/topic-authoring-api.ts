import { z } from 'zod'
import {
  CopyLearningTestToTopicDocument,
  CreateLearningTopicDocument,
  LearningTopicDraftDocument,
  type LearningTopicExerciseRemovalChoice,
  RemoveLearningTopicExerciseDocument,
} from './generated/graphql'
import { executeLearningOperation } from './graphql-client'

const topicIdRevisionSchema = z.object({
  topicId: z.string().min(1),
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
})

const topicDraftSchema = topicIdRevisionSchema.extend({
  accessRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  content: z.unknown(),
  exercises: z.array(
    z.object({
      testId: z.string().min(1),
      title: z.string().nullable(),
      draftPosition: z.number().int().nonnegative().nullable(),
      publishedPosition: z.number().int().nonnegative().nullable(),
    })
  ),
})

export const topicAuthoringApi = {
  create: (operationId: string) =>
    executeLearningOperation(
      CreateLearningTopicDocument,
      { operationId },
      z.object({ createLearningTopic: topicIdRevisionSchema })
    ).then((data) => data.createLearningTopic),
  getDraft: (topicId: string) =>
    executeLearningOperation(
      LearningTopicDraftDocument,
      { topicId },
      z.object({ learningTopicDraft: topicDraftSchema })
    ).then((data) => data.learningTopicDraft),
  copyTest: (input: {
    topicId: string
    sourceTestId: string
    sourceSnapshot: 'DRAFT' | 'PUBLISHED'
    expectedSourceRevision: number
    expectedTopicRevision: number
    operationId: string
  }) =>
    executeLearningOperation(
      CopyLearningTestToTopicDocument,
      input,
      z.object({
        copyLearningTestToTopic: z.object({
          topicId: z.string().min(1),
          testId: z.string().min(1),
          revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
        }),
      })
    ).then((data) => data.copyLearningTestToTopic),
  removeExercise: (input: {
    topicId: string
    testId: string
    expectedRevision: number
    choice: LearningTopicExerciseRemovalChoice
    operationId: string
  }) =>
    executeLearningOperation(
      RemoveLearningTopicExerciseDocument,
      input,
      z.object({
        removeLearningTopicExercise: z.object({
          topicId: z.string().min(1),
          testId: z.string().min(1),
          revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
          result: z.enum(['DELETED', 'KEPT_PRIVATE', 'REMOVED_FROM_DRAFT']),
        }),
      })
    ).then((data) => data.removeLearningTopicExercise),
}
