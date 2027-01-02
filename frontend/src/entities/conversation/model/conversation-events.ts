import { z } from 'zod'
import { MessageKind } from '@/shared/api/social-api'
import type { Message } from './types'

export const CONVERSATION_EVENT = {
  MESSAGE_CREATED: 'MessageCreated',
  READ_UPDATED: 'ReadUpdated',
} as const

const seqSchema = z.number().int().positive()

export const messageSchema: z.ZodType<Message> = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  seq: seqSchema,
  kind: z.enum(MessageKind),
  senderId: z.string().min(1).nullable(),
  clientMessageId: z.string().nullable(),
  body: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
})

export const readMarkSchema = z.object({
  conversationId: z.string().min(1),
  userId: z.string().min(1),
  seq: seqSchema,
})

export type ReadMark = z.infer<typeof readMarkSchema>
