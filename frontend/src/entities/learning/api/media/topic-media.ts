import {
  LEARNING_MEDIA_LIMITS,
  LEARNING_MEDIA_MIME_TYPES,
} from '../../model/schemas/learning-media.schema'
import { LearningApiError } from '../graphql'

export const TOPIC_MEDIA_TICKET_HEADER = 'x-learning-topic-ticket'

const acceptedTopicMediaTypes: ReadonlySet<string> = new Set(
  LEARNING_MEDIA_MIME_TYPES
)

export function topicMediaPath(topicId: string, assetId: string): string {
  return `/api/proxy/learning/topics/${encodeURIComponent(topicId)}/media/${encodeURIComponent(assetId)}`
}

export async function readBoundedImage(response: Response): Promise<Blob> {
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
