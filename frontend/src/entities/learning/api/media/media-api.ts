import {
  LEARNING_MEDIA_LIMITS,
  LEARNING_MEDIA_MIME_TYPES,
  type UploadedLearningMedia,
  uploadedMediaSchema,
} from '../../model/schemas/learning-media.schema'
import { LearningApiError } from '../graphql'

const acceptedImageTypes: ReadonlySet<string> = new Set(
  LEARNING_MEDIA_MIME_TYPES
)

export const learningMediaApi = {
  upload: async (file: File): Promise<UploadedLearningMedia> => {
    if (!acceptedImageTypes.has(file.type))
      throw new LearningApiError(
        'Choose a JPEG, PNG, or WebP image.',
        'INVALID_LEARNING_MEDIA'
      )
    if (file.size === 0 || file.size > LEARNING_MEDIA_LIMITS.MAX_UPLOAD_BYTES)
      throw new LearningApiError(
        'The image must be between 1 byte and 5 MiB.',
        'INVALID_LEARNING_MEDIA'
      )

    const body = new FormData()
    body.append('file', file)

    let response: Response
    try {
      response = await fetch('/api/proxy/learning/media', {
        method: 'POST',
        body,
        cache: 'no-store',
        credentials: 'same-origin',
        signal: AbortSignal.timeout(LEARNING_MEDIA_LIMITS.UPLOAD_TIMEOUT_MS),
      })
    } catch {
      throw new LearningApiError(
        'The image could not be uploaded. Retry when the connection is restored.'
      )
    }

    if (!response.ok)
      throw new LearningApiError(
        'The image could not be uploaded.',
        undefined,
        response.status
      )

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      throw new LearningApiError(
        'The Learning service returned an invalid image response.',
        'INVALID_RESPONSE',
        response.status
      )
    }
    const parsed = uploadedMediaSchema.safeParse(payload)
    if (!parsed.success)
      throw new LearningApiError(
        'The Learning service returned an invalid image response.',
        'INVALID_RESPONSE',
        response.status
      )
    return parsed.data
  },
}
