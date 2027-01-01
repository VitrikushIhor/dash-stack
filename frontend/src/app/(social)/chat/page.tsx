import type { Metadata } from 'next'
import { ChatPage } from '@/views/chat'

export const metadata: Metadata = { title: 'Chat' }

export default function ChatRoute() {
  return <ChatPage />
}
