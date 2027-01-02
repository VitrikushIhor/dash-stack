import { z } from 'zod'
import { RequestBox } from '@/shared/api/social-api'

export const REQUEST_EVENT = {
  RECEIVED: 'RequestReceived',
  ACCEPTED: 'RequestAccepted',
} as const

/** Only what the page uses: the lists are read again after every event. */
const requestEventSchema = z.object({
  id: z.string().min(1),
  partner: z.object({
    userId: z.string().min(1),
    displayName: z.string().min(1),
  }),
})

export const receivedRequestSchema = requestEventSchema.extend({
  box: z.literal(RequestBox.INCOMING),
})

export const acceptedRequestSchema = requestEventSchema.extend({
  box: z.literal(RequestBox.OUTGOING),
  conversationId: z.string().min(1),
})

export type ReceivedRequest = z.infer<typeof receivedRequestSchema>
export type AcceptedRequest = z.infer<typeof acceptedRequestSchema>
