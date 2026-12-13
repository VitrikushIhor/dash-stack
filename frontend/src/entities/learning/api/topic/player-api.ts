import { z } from 'zod'
import { playerContentSchema } from '../../model/learning-content.schema'
import { learningTopicPlayerContentSchema } from '../../model/learning-topic-player.schema'
import {
  LEARNING_MEDIA_LIMITS,
  LEARNING_MEDIA_MIME_TYPES,
} from '../../model/schemas/learning-media.schema'
import {
  openedTestSchema,
  openedTopicSchema,
  openingTicketSchema,
} from '../../model/schemas/topic-player.schema'
import {
  IssueLearningTopicExerciseOpeningTicketDocument,
  IssueLearningTopicOpeningTicketDocument,
  LearningApiError,
  OpenLearningTopicDocument,
  OpenLearningTopicExerciseDocument,
  executeLearningOperation,
} from '../graphql'
import {
  TOPIC_MEDIA_TICKET_HEADER,
  readBoundedImage,
  topicMediaPath,
} from '../media/topic-media'

export const learningTopicPlayerApi = {
  readTopicMedia: async (
    topicId: string,
    assetId: string,
    ticket: string,
    signal?: AbortSignal
  ): Promise<Blob> => {
    let response: Response
    try {
      response = await fetch(topicMediaPath(topicId, assetId), {
        method: 'GET',
        headers: {
          [TOPIC_MEDIA_TICKET_HEADER]: ticket,
          Accept: LEARNING_MEDIA_MIME_TYPES.join(', '),
        },
        cache: 'no-store',
        credentials: 'same-origin',
        signal: AbortSignal.any([
          signal ?? new AbortController().signal,
          AbortSignal.timeout(LEARNING_MEDIA_LIMITS.READ_TIMEOUT_MS),
        ]),
      })
    } catch {
      throw new LearningApiError(
        'The topic image could not be loaded. Retry when the connection is restored.'
      )
    }
    if (!response.ok)
      throw new LearningApiError(
        'The topic image is unavailable.',
        undefined,
        response.status
      )
    return readBoundedImage(response)
  },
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
      z.object({ openLearningTopic: openedTopicSchema })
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
