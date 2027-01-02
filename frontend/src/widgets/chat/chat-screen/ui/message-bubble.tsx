import { cn } from '@/shared/lib/utils'
import { LinkedText, type MessageLink } from '@/features/chat/open-link'
import { type MessageRow } from '../model/chat-rows'
import { formatTime } from '../model/chat-time'
import { getMessageText } from '../model/conversation-text'

type MessageBubbleProps = {
  row: MessageRow
  /** For screen readers: the side and the colour tell it to everyone else */
  authorName: string
  /** Sent or Read, only for my own messages */
  status: string | null
  onOpenLink: (link: MessageLink) => void
}

export function MessageBubble({
  row: { message, isMine, isLastOfGroup },
  authorName,
  status,
  onOpenLink,
}: MessageBubbleProps) {
  const { body, createdAt } = message

  return (
    <div
      className={cn(
        'flex flex-col gap-1',
        isMine ? 'items-end' : 'items-start',
        isLastOfGroup ? 'pb-2' : 'pb-1'
      )}
    >
      {/* Not inside of the text: its letters would decide the direction. */}
      <span className='sr-only'>{authorName}:</span>
      <p
        dir='auto'
        className={cn(
          'max-w-[84%] rounded-[0.875rem] px-3.5 py-2.5 text-start text-[0.9375rem] leading-5.5 wrap-anywhere whitespace-pre-wrap md:max-w-[68%]',
          isMine ? 'bg-primary text-primary-foreground' : 'bg-muted'
        )}
      >
        {body === null ? (
          getMessageText(message)
        ) : (
          <LinkedText text={body} onOpenLink={onOpenLink} />
        )}
      </p>
      {isLastOfGroup && (
        <p className='text-muted-foreground text-xs'>
          <time dateTime={createdAt}>{formatTime(createdAt)}</time>
          {status && ` · ${status}`}
        </p>
      )}
    </div>
  )
}
