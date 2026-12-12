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
import {
  LEARNING_MEDIA_LIMITS,
  LEARNING_MEDIA_MIME_TYPES,
} from './learning-media-api'
import { learningSourceAttributionSchema } from './learning-source-attribution.schema'

const openingTicketSchema = z.object({
  ticket: z.string().min(1),
  admissionDeadline: z.number().int().positive(),
})

const openedTestSchema = z.object({
  openingId: z.string().min(1),
  openingCapability: z.string().nullable(),
  expiresAt: z.string().refine((value) => Number.isFinite(Date.parse(value))),
  sourceAttribution: learningSourceAttributionSchema,
  content: z.unknown(),
})

const TOPIC_MEDIA_TICKET_HEADER = 'x-learning-topic-ticket'
const acceptedTopicMediaTypes: ReadonlySet<string> = new Set(
  LEARNING_MEDIA_MIME_TYPES
)

function topicMediaPath(topicId: string, assetId: string): string {
  return `/api/proxy/learning/topics/${encodeURIComponent(topicId)}/media/${encodeURIComponent(assetId)}`
}

async function readBoundedImage(response: Response): Promise<Blob> {
  const contentType = response.headers
    .get('content-type')
    ?.split(';', 1)[0]
    .trim()
    .toLowerCase()
  if (!contentType || !acceptedTopicMediaTypes.has(contentType))
    throw new LearningApiError(
      'The topic image has an unsupported format.',
      'INVALID_RESPONSE',
      response.status
    )

  const reader = response.body?.getReader()
  if (!reader)
    throw new LearningApiError(
      'The topic image response was empty.',
      'INVALID_RESPONSE',
      response.status
    )

  const chunks: BlobPart[] = []
  let totalBytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      totalBytes += value.byteLength
      if (totalBytes > LEARNING_MEDIA_LIMITS.MAX_UPLOAD_BYTES) {
        await reader.cancel()
        throw new LearningApiError(
          'The topic image exceeds the supported size.',
          'INVALID_RESPONSE',
          response.status
        )
      }
      const chunk = new ArrayBuffer(value.byteLength)
      new Uint8Array(chunk).set(value)
      chunks.push(chunk)
    }
  } finally {
    reader.releaseLock()
  }

  return new Blob(chunks, { type: contentType })
}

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
