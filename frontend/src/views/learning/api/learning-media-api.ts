import { z } from 'zod'
import { LearningApiError } from './graphql-client'

const MAX_LEARNING_MEDIA_UPLOAD_BYTES = 5 * 1024 * 1024

const acceptedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])

const uploadedMediaSchema = z.object({
  id: z.string().uuid(),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  byteSize: z.number().int().positive().max(MAX_LEARNING_MEDIA_UPLOAD_BYTES),
  width: z.number().int().positive().max(4_096),
  height: z.number().int().positive().max(4_096),
})

export type UploadedLearningMedia = z.infer<typeof uploadedMediaSchema>

export const learningMediaApi = {
  upload: async (file: File): Promise<UploadedLearningMedia> => {
    if (!acceptedImageTypes.has(file.type))
      throw new LearningApiError(
        'Choose a JPEG, PNG, or WebP image.',
        'INVALID_LEARNING_MEDIA'
      )
    if (file.size === 0 || file.size > MAX_LEARNING_MEDIA_UPLOAD_BYTES)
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
        signal: AbortSignal.timeout(35_000),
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
