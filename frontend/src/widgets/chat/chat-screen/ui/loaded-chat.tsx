'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useIsTabVisible, useToday } from '@/shared/lib'
import { type Conversation, useHistory } from '@/entities/conversation'
import { useMarkRead } from '@/features/chat/mark-read'
import { type MessageLink, OpenLinkDialog } from '@/features/chat/open-link'
import { buildChatRows } from '../model/chat-rows'
import {
  getConversationName,
  isPartnerDeleted,
} from '../model/conversation-text'
import { useMessageNews } from '../model/use-message-news'
import { useUnreadLine } from '../model/use-unread-line'
import { ChatHeader } from './chat-header'
import { ChatLoadFailed } from './chat-load-failed'
import { MessageList } from './message-list'
import { MessageListSkeleton } from './message-list-skeleton'

type LoadedChatProps = {
  conversation: Conversation
  /** When the page got the chat from the service or from an event */
  updatedAt: number
  myUserId: string
  /** Gets the ID of this chat while its end is on the screen, otherwise null */
  onWatch: (conversationId: string | null) => void
}

export function LoadedChat({
  conversation,
  updatedAt,
  myUserId,
  onWatch,
}: LoadedChatProps) {
  const { id, partner } = conversation
  const today = useToday()
  const isTabVisible = useIsTabVisible()
  const {
    history,
    hasFailed,
    isUpToDate,
    isLoadingOlder,
    hasOlderFailed,
    reload,
    loadOlder,
  } = useHistory(id)
  const news = useMessageNews({ conversation, history, myUserId, isUpToDate })
  const markRead = useMarkRead({ conversation, updatedAt, myUserId })
  const [seenSeq, setSeenSeq] = useState(0)
  const lineAfterSeq = useUnreadLine({ conversation, seenSeq, isTabVisible })
  const [openedLink, setOpenedLink] = useState<
    (MessageLink & { isMine: boolean }) | null
  >(null)

  const rows = useMemo(
    () =>
      history
        ? buildChatRows({ conversation, history, myUserId, lineAfterSeq })
        : [],
    [conversation, history, myUserId, lineAfterSeq]
  )

  const handleSeen = useCallback(
    (seq: number) => {
      setSeenSeq((known) => Math.max(known, seq))
      markRead(seq)
    },
    [markRead]
  )
  const handleFollowingChange = useCallback(
    (isFollowing: boolean) => onWatch(isFollowing ? id : null),
    [id, onWatch]
  )
  useEffect(() => () => onWatch(null), [onWatch])

  return (
    <>
      <ChatHeader conversation={conversation} />
      {hasFailed && <ChatLoadFailed onRetry={() => void reload()} />}
      {!hasFailed && (!history || !today) && <MessageListSkeleton />}
      {history && today && (
        <MessageList
          conversation={conversation}
          rows={rows}
          label={
            isPartnerDeleted(conversation)
              ? 'Messages with a deleted account'
              : `Messages with ${getConversationName(conversation)}`
          }
          today={today}
          hasOlder={history.hasOlder}
          isLoadingOlder={isLoadingOlder}
          hasOlderFailed={hasOlderFailed}
          isTabVisible={isTabVisible}
          onLoadOlder={loadOlder}
          onSeen={handleSeen}
          onFollowingChange={handleFollowingChange}
          onOpenLink={setOpenedLink}
        />
      )}
      <div aria-live='polite' className='sr-only'>
        {news.map(({ id: messageId, text }) => (
          <p key={messageId}>{text}</p>
        ))}
      </div>
      {/* The place of the message field, CH-F6. A deleted account never gets one. */}
      {isPartnerDeleted(conversation) && (
        <p className='text-muted-foreground border-t px-5 py-4 text-center text-[0.8125rem] leading-4.5'>
          You can’t send messages in this chat.
        </p>
      )}
      {openedLink && (
        <OpenLinkDialog
          href={openedLink.href}
          senderName={openedLink.isMine ? null : (partner?.displayName ?? null)}
          onClose={() => setOpenedLink(null)}
        />
      )}
    </>
  )
}
