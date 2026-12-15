import { z } from 'zod'
import { learningSourceAttributionSchema } from './learning-source-attribution.schema'

export const openingTicketSchema = z.object({
  ticket: z.string().min(1),
  admissionDeadline: z.number().int().positive(),
})

export const openedTestSchema = z.object({
  openingId: z.string().min(1),
  openingCapability: z.string().nullable(),
  expiresAt: z.string().refine((value) => Number.isFinite(Date.parse(value))),
  sourceAttribution: learningSourceAttributionSchema,
  content: z.unknown(),
})

export const openedTopicSchema = z.object({
  topicId: z.string().min(1),
  versionNumber: z.number().int().positive(),
  content: z.unknown(),
  viewerCanEdit: z.boolean(),
})
