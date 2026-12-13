import { z } from 'zod'
import { learningSourceAttributionSchema } from './learning-source-attribution.schema'

export const ticketSchema = z.object({ ticket: z.string().min(1) })

export const openingSchema = z.object({
  openingId: z.string(),
  openingCapability: z.string().nullable(),
  expiresAt: z.string().refine((value) => Number.isFinite(Date.parse(value))),
  sourceAttribution: learningSourceAttributionSchema,
  content: z.unknown(),
})
