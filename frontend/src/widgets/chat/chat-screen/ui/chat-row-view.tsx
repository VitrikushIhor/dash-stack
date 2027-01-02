import { MessageKind } from '@/shared/api/social-api'
import type { Conversation } from '@/entities/conversation'
import { type MessageLink } from '@/features/chat/open-link'
import { CHAT_ROW, type ChatRow, type MessageRow } from '../model/chat-rows'
import { formatDayAboveMessages } from '../model/chat-time'
import { getConversationName, getMessageText } from '../model/conversation-text'
import { MessageBubble } from './message-bubble'

const CENTERED_CLASS_NAME =
  'text-muted-foreground pb-3 text-center text-[0.8125rem] leading-4.5 wrap-anywhere'

type ChatRowViewProps = {
  row: ChatRow
  conversation: Conversation
  today: string
  onOpenLink: (link: MessageLink & { isMine: boolean }) => void
}

export function ChatRowView({
  row,
  conversation,
  today,
  onOpenLink,
}: ChatRowViewProps) {
  switch (row.kind) {
    case CHAT_ROW.START:
      return <p className={CENTERED_CLASS_NAME}>{row.text}</p>
    case CHAT_ROW.DAY:
      return (
        <p className={CENTERED_CLASS_NAME}>
          {formatDayAboveMessages(row.createdAt, today)}
        </p>
      )
    case CHAT_ROW.UNREAD:
      return (
        <div className='text-primary before:bg-primary after:bg-primary flex items-center gap-3 pb-3 text-[0.8125rem] leading-4.5 font-semibold before:h-px before:flex-1 after:h-px after:flex-1'>
          New messages
        </div>
      )
    case CHAT_ROW.MESSAGE:
      return row.message.kind === MessageKind.SYSTEM ? (
        <p className={CENTERED_CLASS_NAME}>{getMessageText(row.message)}</p>
      ) : (
        <MessageBubble
          row={row}
          authorName={row.isMine ? 'You' : getConversationName(conversation)}
          status={getStatus(row, conversation)}
          onOpenLink={(link) => onOpenLink({ ...link, isMine: row.isMine })}
        />
      )
  }
}

/** A group has no mark of one partner, so it has no status here. */
function getStatus(
  { message, isMine }: MessageRow,
  { partnerLastReadSeq }: Conversation
): string | null {
  if (!isMine || partnerLastReadSeq === null) return null

  return message.seq <= partnerLastReadSeq ? 'Read' : 'Sent'
}
