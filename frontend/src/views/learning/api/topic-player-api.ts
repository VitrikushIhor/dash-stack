import { z } from 'zod'
import { playerContentSchema } from '../model/learning-content.schema'
import { learningTopicPlayerContentSchema } from '../model/learning-topic-player.schema'
import {
  IssueLearningTopicExerciseOpeningTicketDocument,
  IssueLearningTopicOpeningTicketDocument,
  OpenLearningTopicDocument,
  OpenLearningTopicExerciseDocument,
} from './generated/graphql'
import { LearningApiError, executeLearningOperation } from './graphql-client'

const openingTicketSchema = z.object({
  ticket: z.string().min(1),
  admissionDeadline: z.number().int().positive(),
})

const openedTestSchema = z.object({
  openingId: z.string().min(1),
  openingCapability: z.string().nullable(),
  expiresAt: z.string().refine((value) => Number.isFinite(Date.parse(value))),
  content: z.unknown(),
})

export const learningTopicPlayerApi = {
  issueTopicOpeningTicket: (topicId: string) =>
    executeLearningOperation(
      IssueLearningTopicOpeningTicketDocument,
      { topicId },
      z.object({
        issueLearningTopicOpeningTicket: openingTicketSchema,
      })
    ).then((data) => data.issueLearningTopicOpeningTicket),
  openTopic: async (topicId: string, ticket: string) => {
    const result = await executeLearningOperation(
      OpenLearningTopicDocument,
      { topicId, ticket },
      z.object({
        openLearningTopic: z.object({
          topicId: z.string().min(1),
          versionNumber: z.number().int().positive(),
          content: z.unknown(),
        }),
      })
    ).then((data) => data.openLearningTopic)
    const content = learningTopicPlayerContentSchema.safeParse(result.content)
    if (!content.success)
      throw new LearningApiError(
        'The opened topic has an unsupported format.',
        'INVALID_RESPONSE'
      )
    return { ...result, content: content.data }
  },
  issueExerciseOpeningTicket: (topicId: string, testId: string) =>
    executeLearningOperation(
      IssueLearningTopicExerciseOpeningTicketDocument,
      { topicId, testId },
      z.object({
        issueLearningTopicExerciseOpeningTicket: openingTicketSchema,
      })
    ).then((data) => data.issueLearningTopicExerciseOpeningTicket),
  openExercise: async (topicId: string, testId: string, ticket: string) => {
    const result = await executeLearningOperation(
      OpenLearningTopicExerciseDocument,
      { topicId, testId, ticket },
      z.object({ openLearningTopicExercise: openedTestSchema })
    ).then((data) => data.openLearningTopicExercise)
    const content = playerContentSchema.safeParse(result.content)
    if (!content.success)
      throw new LearningApiError(
        'The opened test has an unsupported format.',
        'INVALID_RESPONSE'
      )
    return { ...result, content: content.data }
  },
}
