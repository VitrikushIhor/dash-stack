import type { Metadata } from 'next'
import { ensureSocialChatEnabled } from '@/shared/lib/server'

export const metadata: Metadata = { title: 'Chat' }

/** The layout shows the list of chats. */
export default function ChatRoute() {
  ensureSocialChatEnabled()

  return null
}
