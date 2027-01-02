import { z } from 'zod'
import { chatHub } from '@/shared/api/social-chat'

const replySchema = z.object({ lastReadSeq: z.number().int().nullable() })

/** Returns my mark after the call, or null when it was not saved. */
export async function markRead(
  conversationId: string,
  seq: number
): Promise<number | null> {
  try {
    const reply = await chatHub.invoke('MarkRead', { conversationId, seq })

    return replySchema.safeParse(reply).data?.lastReadSeq ?? null
  } catch {
    return null
  }
}
