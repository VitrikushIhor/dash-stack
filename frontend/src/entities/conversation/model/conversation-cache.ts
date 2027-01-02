import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import { patchQueries } from '@/shared/api'
import { conversationApi } from '../api/conversation-api'
import { conversationKeys } from '../api/conversation-query-keys'
import {
  MAX_UNREAD_COUNT,
  getLastSeq,
  isFromAnother,
  mergeConversation,
  withMessage,
} from './conversation'
import { type ReadMark } from './conversation-events'
import { type History, addMessage, getNewestSeq } from './history'
import type { Conversation, ConversationPage, Message } from './types'

type ConversationList = InfiniteData<ConversationPage>

/** An answer can be older than the last event. The next one cannot, unless one more event came. */
const MAX_READ_ATTEMPTS = 3

const isListed = ({ pages }: ConversationList, id: string) =>
  pages.some(({ items }) => items.some((chat) => chat.id === id))

/** Changes a chat in the list and in the open chat. */
function updateConversation(
  queryClient: QueryClient,
  id: string,
  update: (conversation: Conversation) => Conversation
): void {
  patchQueries<Conversation>(queryClient, conversationKeys.detail(id), update)
  patchQueries<ConversationList>(
    queryClient,
    conversationKeys.list(),
    (list) => {
      if (!isListed(list, id)) return list

      return {
        ...list,
        pages: list.pages.map((page) => ({
          ...page,
          items: page.items.map((chat) =>
            chat.id === id ? update(chat) : chat
          ),
        })),
      }
    }
  )
}

/**
 * Adds a chat that the loaded pages do not have. One that is older than all of them waits for its
 * own page, or there would be a hole in the list in front of it.
 */
function addToList(list: ConversationList, chat: Conversation) {
  const [first, ...rest] = list.pages
  const lastPage = list.pages.at(-1)
  const oldest = lastPage?.items.at(-1)
  const belongsToNextPage =
    lastPage?.nextCursor &&
    oldest &&
    Date.parse(chat.updatedAt) < Date.parse(oldest.updatedAt)
  if (!first || isListed(list, chat.id) || belongsToNextPage) return list

  return {
    ...list,
    pages: [{ ...first, items: [chat, ...first.items] }, ...rest],
  }
}

export function findConversation(
  queryClient: QueryClient,
  id: string
): Conversation | undefined {
  return (
    queryClient.getQueryData<Conversation>(conversationKeys.detail(id)) ??
    findListedConversation(queryClient, id)
  )
}

export function findListedConversation(
  queryClient: QueryClient,
  id: string
): Conversation | undefined {
  return queryClient
    .getQueryData<ConversationList>(conversationKeys.list())
    ?.pages.flatMap(({ items }) => items)
    .find((chat) => chat.id === id)
}

/** Reads one chat again. A failure changes nothing: the next read of the list corrects it. */
export async function reloadConversation(
  queryClient: QueryClient,
  id: string
): Promise<void> {
  for (let attempt = 0; attempt < MAX_READ_ATTEMPTS; attempt += 1) {
    const incoming = await conversationApi.getOne(id).catch(() => null)
    if (!incoming) return

    const known = findConversation(queryClient, id)
    updateConversation(queryClient, id, (chat) =>
      mergeConversation(chat, incoming)
    )
    patchQueries<ConversationList>(
      queryClient,
      conversationKeys.list(),
      (list) => addToList(list, incoming)
    )
    if (!known || getLastSeq(known) <= getLastSeq(incoming)) return
  }
}

type NewMessage = {
  message: Message
  myUserId: string
  /** The person looks at the end of this chat right now, so the number must not appear at all */
  isWatched: boolean
}

/** Shows a message from an event in the list and in the history. */
export function applyMessage(
  queryClient: QueryClient,
  { message, myUserId, isWatched }: NewMessage
): void {
  const { conversationId, seq } = message
  const historyKey = conversationKeys.history(conversationId)

  queryClient.setQueryData<History>(
    historyKey,
    (history) => history && addMessage(history, message)
  )
  if (queryClient.getQueryData<History>(historyKey)?.ahead.length) {
    // A read that is on its way sees the gap by itself.
    void queryClient.invalidateQueries(
      { queryKey: historyKey, exact: true },
      { cancelRefetch: false }
    )
  }

  const known = findConversation(queryClient, conversationId)
  const isListKnown = findListedConversation(queryClient, conversationId)
  const isUnread = !isWatched && isFromAnother(message, myUserId)
  updateConversation(queryClient, conversationId, (chat) =>
    withMessage(chat, message, isUnread)
  )

  // After a gap the number of unread messages is a guess.
  const hasGap = known && seq > getLastSeq(known) + 1
  if (!isListKnown || hasGap) {
    void reloadConversation(queryClient, conversationId)
  }
}

/** Null when the history does not reach both ends, so only the service can count. */
function countUnreadAfter(
  queryClient: QueryClient,
  chat: Conversation,
  { userId, seq }: ReadMark
): number | null {
  const lastSeq = getLastSeq(chat)
  if (seq >= lastSeq) return 0

  const history = queryClient.getQueryData<History>(
    conversationKeys.history(chat.id)
  )
  const isCovered =
    history &&
    getNewestSeq(history) === lastSeq &&
    history.messages[0].seq <= seq + 1
  if (!isCovered) return null

  return Math.min(
    history.messages.filter(
      (message) => message.seq > seq && isFromAnother(message, userId)
    ).length,
    MAX_UNREAD_COUNT
  )
}

/** Reading never raises the number: a newer message can be on the screen, but not long enough yet. */
function countLeftUnread(
  queryClient: QueryClient,
  chat: Conversation,
  mark: ReadMark
): number {
  const left = countUnreadAfter(queryClient, chat, mark) ?? chat.unreadCount

  return Math.min(left, chat.unreadCount)
}

function setUnreadCount(chat: Conversation, unreadCount: number) {
  return unreadCount === chat.unreadCount ? chat : { ...chat, unreadCount }
}

/** Shows at once that I have seen the messages, before the service has saved the mark. */
export function applySeenMessages(
  queryClient: QueryClient,
  mark: ReadMark
): void {
  updateConversation(queryClient, mark.conversationId, (chat) =>
    setUnreadCount(chat, countLeftUnread(queryClient, chat, mark))
  )
}

/** Counts again when I leave a chat: a message that came just before was watched, but not read. */
export function applyLeftChat(queryClient: QueryClient, mark: ReadMark): void {
  updateConversation(queryClient, mark.conversationId, (chat) =>
    setUnreadCount(
      chat,
      countUnreadAfter(queryClient, chat, mark) ?? chat.unreadCount
    )
  )
}

/** Moves my mark or the mark of the partner. Marks can come in any order and never go back. */
export function applyReadMark(
  queryClient: QueryClient,
  mark: ReadMark,
  myUserId: string
): void {
  const { conversationId, userId, seq } = mark
  const known = findConversation(queryClient, conversationId)

  updateConversation(queryClient, conversationId, (chat) => {
    if (userId !== myUserId) {
      return seq > (chat.partnerLastReadSeq ?? 0)
        ? { ...chat, partnerLastReadSeq: seq }
        : chat
    }
    if (seq <= chat.lastReadSeq) return chat

    return {
      ...chat,
      lastReadSeq: seq,
      unreadCount: countLeftUnread(queryClient, chat, mark),
    }
  })

  // The answer to my call and the event tell the same: the second one moves nothing.
  const isMoved = userId === myUserId && known && seq > known.lastReadSeq
  if (isMoved && countUnreadAfter(queryClient, known, mark) === null) {
    void reloadConversation(queryClient, conversationId)
  }
}

/** A chat that was open before keeps its own copy. Events that were lost are missing in it. */
export function applyListedConversations(
  queryClient: QueryClient,
  listed: readonly Conversation[]
): void {
  for (const incoming of listed) {
    queryClient.setQueryData<Conversation>(
      conversationKeys.detail(incoming.id),
      (known) => known && mergeConversation(known, incoming)
    )
  }
}
