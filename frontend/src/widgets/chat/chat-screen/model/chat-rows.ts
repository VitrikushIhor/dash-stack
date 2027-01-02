import { ConversationKind, MessageKind } from '@/shared/api/social-api'
import { getLocalDay } from '@/shared/lib'
import {
  type Conversation,
  type History,
  type Message,
  isFromAnother,
} from '@/entities/conversation'

export const CHAT_ROW = {
  /** Whose request opened the chat, above the introduction */
  START: 'START',
  DAY: 'DAY',
  /** The "New messages" line */
  UNREAD: 'UNREAD',
  MESSAGE: 'MESSAGE',
} as const

export type MessageRow = {
  kind: typeof CHAT_ROW.MESSAGE
  key: string
  message: Message
  isMine: boolean
  /** The time stands only under the last message of a group */
  isLastOfGroup: boolean
}

export type ChatRow =
  | { kind: typeof CHAT_ROW.START; key: string; text: string }
  | { kind: typeof CHAT_ROW.DAY; key: string; createdAt: string }
  | { kind: typeof CHAT_ROW.UNREAD; key: string }
  | MessageRow

/** One author, one day, and no long pause between two messages. */
const MAX_GROUP_PAUSE_MS = 5 * 60_000

type ChatRowsOptions = {
  conversation: Conversation
  history: History
  myUserId: string
  /** The "New messages" line stands after this message; null without a line */
  lineAfterSeq: number | null
}

const getDay = ({ createdAt }: Message) => getLocalDay(new Date(createdAt))

function isSameGroup(message: Message, next: Message | undefined): boolean {
  if (!next || next.senderId !== message.senderId) return false
  if (next.kind !== message.kind || getDay(next) !== getDay(message)) {
    return false
  }

  return (
    Date.parse(next.createdAt) - Date.parse(message.createdAt) <=
    MAX_GROUP_PAUSE_MS
  )
}

/** The introduction is the only text that no app has sent as a message. */
function getStartText(
  { kind, partner }: Conversation,
  { messages, hasOlder }: History,
  myUserId: string
): string | null {
  const first = messages[0]
  const isIntroduction =
    kind === ConversationKind.DIRECT &&
    first?.seq === 1 &&
    first.kind === MessageKind.TEXT &&
    first.clientMessageId === null
  if (hasOlder || !isIntroduction || !partner) return null

  const event =
    first.senderId === myUserId
      ? `${partner.displayName} accepted your request.`
      : `You accepted ${partner.displayName}’s request.`

  return `${event} This was the first message.`
}

function findFirstUnread(
  { messages, hasOlder }: History,
  myUserId: string,
  lineAfterSeq: number | null
): Message | undefined {
  if (lineAfterSeq === null) return undefined

  const isMarkLoaded =
    !hasOlder || (messages[0] && messages[0].seq <= lineAfterSeq + 1)
  if (!isMarkLoaded) return undefined

  return messages.find(
    (message) => message.seq > lineAfterSeq && isFromAnother(message, myUserId)
  )
}

/**
 * The lines of a chat. A row never changes when older messages come above it, so the scroll
 * position holds: its height depends only on what follows, and the day of the oldest loaded message
 * is missing until it is known that the day starts there.
 */
export function buildChatRows({
  conversation,
  history,
  myUserId,
  lineAfterSeq,
}: ChatRowsOptions): ChatRow[] {
  const { messages, hasOlder } = history
  const rows: ChatRow[] = []
  const startText = getStartText(conversation, history, myUserId)
  const firstUnread = findFirstUnread(history, myUserId, lineAfterSeq)

  if (startText) {
    rows.push({ kind: CHAT_ROW.START, key: 'start', text: startText })
  }

  messages.forEach((message, index) => {
    const previous = messages[index - 1]
    const next = messages[index + 1]
    const startsDay = previous
      ? getDay(previous) !== getDay(message)
      : !hasOlder

    if (message === firstUnread) {
      rows.push({ kind: CHAT_ROW.UNREAD, key: 'unread' })
    }
    if (startsDay) {
      rows.push({
        kind: CHAT_ROW.DAY,
        key: `day-${message.id}`,
        createdAt: message.createdAt,
      })
    }
    rows.push({
      kind: CHAT_ROW.MESSAGE,
      key: message.id,
      message,
      isMine: message.senderId === myUserId,
      isLastOfGroup: next === firstUnread || !isSameGroup(message, next),
    })
  })

  return rows
}

/** A new message and the lines that belong above it: the person wants to see all of them. */
export function findFirstRowAfter(
  rows: readonly ChatRow[],
  seq: number
): number {
  let index = rows.findIndex(
    (row) => row.kind === CHAT_ROW.MESSAGE && row.message.seq > seq
  )
  while (index > 0 && rows[index - 1].kind !== CHAT_ROW.MESSAGE) index -= 1

  return index
}
