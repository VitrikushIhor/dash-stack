import type { Metadata } from 'next'
import { ensureSocialChatEnabled } from '@/shared/lib/server'

// The name of the person stays out of the browser history.
export const metadata: Metadata = { title: 'Chat' }

/** The layout opens the chat from the address. */
export default function ChatConversationRoute() {
  ensureSocialChatEnabled()

  return null
}
