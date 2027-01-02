import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import type { Conversation } from '@/entities/conversation'
import {
  getConversationName,
  isPartnerDeleted,
} from '../model/conversation-text'
import { BackToChatsLink } from './back-to-chats-link'
import { ConversationAvatar } from './conversation-avatar'

/** Online status and the menu of the chat come with their own cards, CH-F8 and CH-F7. */
export function ChatHeader({ conversation }: { conversation: Conversation }) {
  const { partner } = conversation
  const name = getConversationName(conversation)

  return (
    <header className='flex items-center gap-3 border-b px-5 py-3.5'>
      <BackToChatsLink />
      <ConversationAvatar conversation={conversation} className='size-10' />
      <div className='min-w-0'>
        <h2
          data-chat-title
          tabIndex={-1}
          className='truncate text-base leading-5.5 font-semibold outline-none'
        >
          {partner ? (
            <Link
              href={ROUTES.partner(partner.userId)}
              className='focus-visible:outline-ring rounded-sm hover:underline focus-visible:outline-2'
            >
              {name}
            </Link>
          ) : (
            name
          )}
        </h2>
        {isPartnerDeleted(conversation) && (
          <p className='text-muted-foreground text-[0.8125rem] leading-4.5'>
            This person left Dash Stack
          </p>
        )}
      </div>
    </header>
  )
}
