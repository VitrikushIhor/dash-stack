'use client'

import { useCallback, useRef } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { MessageSquareIcon } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/core/button'
import { EmptyState } from '@/shared/ui/feedback'
import { useConversationList } from '@/entities/conversation'
import { useChatUpdates } from '../model/use-chat-updates'
import { useScreenFocus } from '../model/use-screen-focus'
import { ChatList } from './chat-list'
import { ChatListSkeleton } from './chat-list-skeleton'
import { OpenChat } from './open-chat'

/**
 * The list of chats and the open chat. It belongs to the layout of both routes, so opening another
 * chat keeps the list, its scroll position and everything that is loaded.
 */
export function ChatScreen({ myUserId }: { myUserId: string }) {
  const { conversationId = null } = useParams<{ conversationId?: string }>()
  const watchedChatId = useRef<string | null>(null)
  const list = useConversationList()
  const screenRef = useScreenFocus(conversationId)
  useChatUpdates({ myUserId, watchedChatId })

  const handleWatch = useCallback((id: string | null) => {
    watchedChatId.current = id
  }, [])

  const hasNoChats = list.conversations?.length === 0 && !list.hasMore
  if (hasNoChats && !conversationId) return <NoChatsState />

  return (
    <div
      ref={screenRef}
      className='bg-card flex h-full overflow-hidden md:rounded-[0.875rem] md:border md:shadow-xs'
    >
      <section
        aria-label='Chats'
        className={cn(
          'min-w-0 flex-1 flex-col md:flex md:max-w-78 md:border-e',
          conversationId ? 'hidden' : 'flex'
        )}
      >
        <div className='flex items-center justify-between gap-2 px-4 pt-4 pb-3'>
          <h2 className='text-2xl leading-9 font-bold md:text-xl md:leading-7'>
            Chats
          </h2>
          <Button asChild variant='outline' className='md:hidden'>
            <Link href={ROUTES.partners}>Find a partner</Link>
          </Button>
        </div>
        <div className='min-h-0 flex-1 overflow-y-auto'>
          {list.conversations || list.hasFailed ? (
            <ChatList
              state={list}
              myUserId={myUserId}
              openChatId={conversationId}
            />
          ) : (
            <ChatListSkeleton />
          )}
        </div>
      </section>
      <section
        aria-label='Open chat'
        className={cn(
          'min-w-0 flex-1 flex-col md:flex',
          conversationId ? 'flex' : 'hidden'
        )}
      >
        {conversationId ? (
          <OpenChat
            key={conversationId}
            conversationId={conversationId}
            myUserId={myUserId}
            onWatch={handleWatch}
          />
        ) : (
          <p className='text-muted-foreground m-auto p-5 text-sm'>
            Choose a chat to read its messages.
          </p>
        )}
      </section>
    </div>
  )
}

function NoChatsState() {
  return (
    <EmptyState
      icon={MessageSquareIcon}
      title='No chats yet'
      description='Find someone who speaks your language and send a short request.'
      titleAs='h2'
      className='bg-card m-4 md:m-0'
      action={
        <Button asChild>
          <Link href={ROUTES.partners}>Find a partner</Link>
        </Button>
      }
    />
  )
}
