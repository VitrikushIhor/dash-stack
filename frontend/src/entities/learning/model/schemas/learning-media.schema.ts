import { z } from 'zod'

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

export const ACCEPTED_LEARNING_IMAGE_TYPES: ReadonlySet<string> = new Set(
  LEARNING_MEDIA_MIME_TYPES
)

export const uploadedMediaSchema = z.object({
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
