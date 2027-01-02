import { ConversationKind, MessageKind } from '@/shared/api/social-api'
import type { Conversation, Message } from '@/entities/conversation'

const DELETED_MESSAGE = 'This message was deleted.'
const DELETED_ACCOUNT = 'Deleted account'
const UNNAMED_GROUP = 'Group'

/** A preview is one line; the whole text can have 2000 characters. */
const MAX_PREVIEW_LENGTH = 200

/** A group has no partner either, so null alone does not mean a deleted account. */
export const isPartnerDeleted = ({ kind, partner }: Conversation): boolean =>
  kind === ConversationKind.DIRECT && partner === null

export function getConversationName({
  kind,
  title,
  partner,
}: Conversation): string {
  if (kind === ConversationKind.GROUP) return title ?? UNNAMED_GROUP

  return partner?.displayName ?? DELETED_ACCOUNT
}

/** The text was erased together with the account of the sender. */
export const getMessageText = ({ kind, body }: Message): string =>
  body ?? (kind === MessageKind.TEXT ? DELETED_MESSAGE : '')

/** The beginning of a text, without cutting a character in two. */
export const shorten = (text: string): string => {
  const characters = Array.from(text)
  if (characters.length <= MAX_PREVIEW_LENGTH) return text

  return `${characters.slice(0, MAX_PREVIEW_LENGTH).join('')}…`
}

export function getPreview(
  { lastMessage }: Conversation,
  myUserId: string
): string {
  if (!lastMessage) return 'No messages yet'

  const text = shorten(getMessageText(lastMessage))

  return lastMessage.senderId === myUserId ? `You: ${text}` : text
}
