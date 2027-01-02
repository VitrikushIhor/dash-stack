import { type ReactNode, Suspense } from 'react'
import { ensureSocialChatEnabled } from '@/shared/lib/server'
import { ChatPage } from '@/views/chat'

export const dynamic = 'force-dynamic'

/**
 * Shows the list and the open chat for both routes. The pages below are empty: they only give the
 * address, so opening another chat does not wait for the server.
 */
export default function ChatLayout({ children }: { children: ReactNode }) {
  ensureSocialChatEnabled()

  return (
    <>
      <Suspense>
        <ChatPage />
      </Suspense>
      {children}
    </>
  )
}
