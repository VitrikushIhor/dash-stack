import { z } from 'zod'

export const learningSourceAttributionSchema = z.object({
  displayName: z.string().min(1),
  avatarKey: z.string().nullable(),
})

export type LearningSourceAttribution = z.infer<
  typeof learningSourceAttributionSchema
>
