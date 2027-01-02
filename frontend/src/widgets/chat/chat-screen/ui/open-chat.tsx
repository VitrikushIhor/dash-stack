'use client'

import { useConversation } from '@/entities/conversation'
import { BackToChatsLink } from './back-to-chats-link'
import { ChatLoadFailed } from './chat-load-failed'
import { ChatNotAvailable } from './chat-not-available'
import { LoadedChat } from './loaded-chat'
import { OpenChatSkeleton } from './open-chat-skeleton'

type OpenChatProps = {
  conversationId: string
  myUserId: string
  onWatch: (conversationId: string | null) => void
}

export function OpenChat({ conversationId, myUserId, onWatch }: OpenChatProps) {
  const { conversation, updatedAt, isMissing, hasFailed, reload } =
    useConversation(conversationId)

  if (isMissing) return <ChatNotAvailable />
  if (hasFailed) {
    return (
      <>
        <div className='border-b px-5 py-3.5 md:hidden'>
          <BackToChatsLink />
        </div>
        <ChatLoadFailed onRetry={() => void reload()} />
      </>
    )
  }
  if (!conversation) return <OpenChatSkeleton />

  return (
    <LoadedChat
      conversation={conversation}
      updatedAt={updatedAt}
      myUserId={myUserId}
      onWatch={onWatch}
    />
  )
}
