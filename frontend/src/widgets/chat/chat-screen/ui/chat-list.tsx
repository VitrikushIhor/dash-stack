'use client'

import { useLoadMoreFocus, useToday } from '@/shared/lib'
import { WidgetErrorState } from '@/shared/ui/feedback'
import { LoadMoreButton } from '@/shared/ui/load-more-button'
import { type useConversationList } from '@/entities/conversation'
import { ChatListItem } from './chat-list-item'
import { ChatListSkeleton } from './chat-list-skeleton'

type ChatListProps = {
  state: ReturnType<typeof useConversationList>
  myUserId: string
  openChatId: string | null
}

const keepFocus = () => undefined

export function ChatList({
  state: {
    conversations = [],
    hasFailed,
    hasMore,
    isLoadingMore,
    hasLoadMoreFailed,
    reload,
    loadMore,
  },
  myUserId,
  openChatId,
}: ChatListProps) {
  const today = useToday()
  const { listRef, buttonRef, rememberEnd } = useLoadMoreFocus({
    count: conversations.length,
    isLoadingMore,
    onFocusLost: keepFocus,
  })

  if (hasFailed) {
    return (
      <WidgetErrorState
        title='Couldn’t load your chats'
        description='Check your connection and try again.'
        retryLabel='Try again'
        onRetry={() => void reload()}
        className='m-4'
      />
    )
  }
  if (!today) return <ChatListSkeleton />
  if (conversations.length === 0) {
    return (
      <p className='text-muted-foreground px-4 py-3 text-sm'>No chats yet</p>
    )
  }

  return (
    <>
      <ul ref={listRef}>
        {conversations.map((conversation) => (
          <li key={conversation.id}>
            <ChatListItem
              conversation={conversation}
              myUserId={myUserId}
              today={today}
              isOpen={conversation.id === openChatId}
            />
          </li>
        ))}
      </ul>
      {hasLoadMoreFailed && (
        <p role='alert' className='text-destructive px-4 pt-3 text-sm'>
          Couldn’t load more chats. Check your connection and try again.
        </p>
      )}
      {hasMore && (
        <div className='flex justify-center p-4'>
          <LoadMoreButton
            ref={buttonRef}
            label='Load more chats'
            isLoading={isLoadingMore}
            hasFailed={hasLoadMoreFailed}
            onClick={() => {
              if (isLoadingMore) return
              rememberEnd()
              void loadMore()
            }}
          />
        </div>
      )}
    </>
  )
}
