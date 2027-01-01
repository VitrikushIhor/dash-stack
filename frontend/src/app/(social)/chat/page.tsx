import type { Metadata } from 'next'
import { ensureSocialChatEnabled } from '@/shared/lib/server'
import { ChatPage } from '@/views/chat'

export const metadata: Metadata = { title: 'Chat' }

export default function ChatRoute() {
  ensureSocialChatEnabled()

  return <ChatPage />
}
