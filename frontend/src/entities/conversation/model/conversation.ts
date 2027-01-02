import { MessageKind } from '@/shared/api/social-api'
import type { Conversation, Message } from './types'

/** The service stops counting here: 100 means 100 or more. */
export const MAX_UNREAD_COUNT = 100

export const getLastSeq = ({ lastMessage }: Conversation): number =>
  lastMessage?.seq ?? 0

/** My own and SYSTEM messages never count as unread. */
export const isFromAnother = (
  { kind, senderId }: Message,
  myUserId: string
): boolean => kind === MessageKind.TEXT && senderId !== myUserId

const getLater = (one: number | null, other: number | null): number | null => {
  if (one === null || other === null) return one ?? other

  return Math.max(one, other)
}

/**
 * Puts together what the page knows and what the service has just sent. The answer can be older than
 * an event that came while it was on its way, so nothing goes back.
 */
export function mergeConversation(
  known: Conversation | undefined,
  incoming: Conversation
): Conversation {
  if (!known) return incoming

  const isOutdated = getLastSeq(incoming) < getLastSeq(known)
  const isCountOutdated = isOutdated || incoming.lastReadSeq < known.lastReadSeq

  return {
    ...incoming,
    lastMessage: isOutdated ? known.lastMessage : incoming.lastMessage,
    updatedAt: isOutdated ? known.updatedAt : incoming.updatedAt,
    unreadCount: isCountOutdated ? known.unreadCount : incoming.unreadCount,
    lastReadSeq: Math.max(known.lastReadSeq, incoming.lastReadSeq),
    partnerLastReadSeq: getLater(
      known.partnerLastReadSeq,
      incoming.partnerLastReadSeq
    ),
  }
}

/** A message that is not newer than the last one changes nothing: it came twice or late. */
export function withMessage(
  conversation: Conversation,
  message: Message,
  isUnread: boolean
): Conversation {
  if (message.seq <= getLastSeq(conversation)) return conversation

  return {
    ...conversation,
    lastMessage: message,
    updatedAt: message.createdAt,
    unreadCount: Math.min(
      conversation.unreadCount + Number(isUnread),
      MAX_UNREAD_COUNT
    ),
  }
}

/** The latest first. The time has more digits than a Date, so equal ones keep the service order. */
export const byLatestChange = (
  one: Conversation,
  other: Conversation
): number => Date.parse(other.updatedAt) - Date.parse(one.updatedAt)
