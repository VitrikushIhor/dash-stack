import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { cn } from '@/shared/lib/utils'
import { type Conversation, MAX_UNREAD_COUNT } from '@/entities/conversation'
import { formatTimeInList } from '../model/chat-time'
import { getConversationName, getPreview } from '../model/conversation-text'
import { ConversationAvatar } from './conversation-avatar'

type ChatListItemProps = {
  conversation: Conversation
  myUserId: string
  today: string
  isOpen: boolean
}

export function ChatListItem({
  conversation,
  myUserId,
  today,
  isOpen,
}: ChatListItemProps) {
  const { id, unreadCount, updatedAt } = conversation
  const isUnread = unreadCount > 0

  return (
    <Link
      href={ROUTES.chatConversation(id)}
      data-chat-link={id}
      aria-current={isOpen ? 'true' : undefined}
      className={cn(
        'focus-visible:outline-ring flex items-center gap-3 px-4 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2',
        isOpen ? 'bg-primary/10' : 'hover:bg-accent'
      )}
    >
      <ConversationAvatar conversation={conversation} className='size-11' />
      <span className='flex min-w-0 flex-1 flex-col gap-0.5'>
        <span className='flex items-baseline justify-between gap-2'>
          <span className='truncate text-[0.9375rem] font-semibold'>
            {getConversationName(conversation)}
          </span>
          <time
            dateTime={updatedAt}
            className={cn(
              'shrink-0 text-xs',
              isOpen ? 'text-foreground' : 'text-muted-foreground'
            )}
          >
            {formatTimeInList(updatedAt, today)}
          </time>
        </span>
        <span className='flex items-center justify-between gap-2'>
          <span
            dir='auto'
            className={cn(
              'min-w-0 flex-1 truncate text-start text-sm',
              isUnread && 'font-semibold',
              !isUnread && !isOpen && 'text-muted-foreground'
            )}
          >
            {getPreview(conversation, myUserId)}
          </span>
          {isUnread && <UnreadCount count={unreadCount} />}
        </span>
      </span>
    </Link>
  )
}

function UnreadCount({ count }: { count: number }) {
  const label = count >= MAX_UNREAD_COUNT ? `${MAX_UNREAD_COUNT - 1}+` : count

  return (
    <span className='bg-primary text-primary-foreground flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-semibold'>
      {label} <span className='sr-only'>unread</span>
    </span>
  )
}
