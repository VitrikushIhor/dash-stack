import { z } from 'zod'
import { LearningApiError } from '@/shared/api/learning-graphql'

const MIB = 1024 * 1024

export const LEARNING_MEDIA_LIMITS = {
  MAX_UPLOAD_BYTES: 5 * MIB,
  MAX_DIMENSION_PX: 4_096,
  UPLOAD_TIMEOUT_MS: 35_000,
  READ_TIMEOUT_MS: 35_000,
} as const

export const LEARNING_MEDIA_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

const acceptedImageTypes: ReadonlySet<string> = new Set(
  LEARNING_MEDIA_MIME_TYPES
)

const uploadedMediaSchema = z.object({
  id: z.string().uuid(),
  mimeType: z.enum(LEARNING_MEDIA_MIME_TYPES),
  byteSize: z
    .number()
    .int()
    .positive()
    .max(LEARNING_MEDIA_LIMITS.MAX_UPLOAD_BYTES),
  width: z
    .number()
    .int()
    .positive()
    .max(LEARNING_MEDIA_LIMITS.MAX_DIMENSION_PX),
  height: z
    .number()
    .int()
    .positive()
    .max(LEARNING_MEDIA_LIMITS.MAX_DIMENSION_PX),
})

export type UploadedLearningMedia = z.infer<typeof uploadedMediaSchema>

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
