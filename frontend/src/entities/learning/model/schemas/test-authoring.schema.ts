import { z } from 'zod'

export const idRevisionSchema = z.object({
  testId: z.string(),
  revision: z.number().int(),
})

export const ticketSchema = z.object({ ticket: z.string().min(1) })

export const draftSchema = z.object({
  testId: z.string(),
  revision: z.number().int(),
  accessRevision: z.number().int(),
  visibility: z.enum(['PRIVATE', 'UNLISTED', 'PUBLIC']).nullable(),
  topicId: z.string().nullable(),
  content: z.unknown(),
})

export const publishedSchema = z.object({
  testId: z.string(),
  versionNumber: z.number().int(),
})

export const visibilitySchema = z.object({
  testId: z.string(),
  visibility: z.enum(['PRIVATE', 'UNLISTED', 'PUBLIC']),
  accessRevision: z.number().int(),
})
