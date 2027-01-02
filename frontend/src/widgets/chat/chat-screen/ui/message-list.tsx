'use client'

import { Button } from '@/shared/ui/core/button'
import type { Conversation } from '@/entities/conversation'
import { type MessageLink } from '@/features/chat/open-link'
import { CHAT_ROW, type ChatRow } from '../model/chat-rows'
import { useMessageScroll } from '../model/use-message-scroll'
import { ChatRowView } from './chat-row-view'

type MessageListProps = {
  conversation: Conversation
  rows: readonly ChatRow[]
  label: string
  today: string
  hasOlder: boolean
  isLoadingOlder: boolean
  hasOlderFailed: boolean
  isTabVisible: boolean
  onLoadOlder: () => void
  onSeen: (seq: number) => void
  onFollowingChange: (isFollowing: boolean) => void
  onOpenLink: (link: MessageLink & { isMine: boolean }) => void
}

export function MessageList({
  conversation,
  rows,
  label,
  today,
  hasOlder,
  isLoadingOlder,
  hasOlderFailed,
  isTabVisible,
  onLoadOlder,
  onSeen,
  onFollowingChange,
  onOpenLink,
}: MessageListProps) {
  const { areaRef, virtualizer, handleScroll, handleUserInput } =
    useMessageScroll({
      rows,
      hasOlder,
      canLoadOlder: hasOlder && !isLoadingOlder && !hasOlderFailed,
      isTabVisible,
      onLoadOlder,
      onSeen,
      onFollowingChange,
    })

  return (
    <div
      ref={areaRef}
      role='log'
      aria-label={label}
      // Scrolling adds and removes messages, so new ones are announced outside of it.
      aria-live='off'
      tabIndex={0}
      onScroll={handleScroll}
      onWheel={handleUserInput}
      onTouchMove={handleUserInput}
      onPointerDown={handleUserInput}
      onKeyDown={handleUserInput}
      className='focus-visible:outline-ring min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 focus-visible:outline-2 focus-visible:-outline-offset-2'
    >
      <div
        className='relative'
        style={{ height: `${virtualizer.getTotalSize()}px` }}
      >
        {hasOlder && (
          <div className='text-muted-foreground absolute inset-x-0 top-0 flex h-14 items-center justify-center gap-3 text-[0.8125rem]'>
            {isLoadingOlder && <p>Loading older messages…</p>}
            {hasOlderFailed && (
              <>
                <p role='alert' className='text-destructive'>
                  Couldn’t load older messages.
                </p>
                <Button variant='outline' size='sm' onClick={onLoadOlder}>
                  Try again
                </Button>
              </>
            )}
          </div>
        )}
        {virtualizer.getVirtualItems().map(({ index, key, start }) => {
          const row = rows[index]

          return (
            <div
              key={key}
              ref={virtualizer.measureElement}
              data-index={index}
              data-seq={
                row.kind === CHAT_ROW.MESSAGE ? row.message.seq : undefined
              }
              className='absolute inset-x-0 top-0'
              style={{ transform: `translateY(${start}px)` }}
            >
              <ChatRowView
                row={row}
                conversation={conversation}
                today={today}
                onOpenLink={onOpenLink}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
