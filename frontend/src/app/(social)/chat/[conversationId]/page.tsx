import type { Metadata } from 'next'
import { ChatPage } from '@/views/chat'

export const metadata: Metadata = { title: 'Chat' }

/** Placeholder: CH-F5 opens the chat with this ID. */
export default function ChatConversationRoute() {
  return <ChatPage />
}
