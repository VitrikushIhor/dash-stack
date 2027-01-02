import type { QueryClient } from '@tanstack/react-query'
import { conversationApi } from '../api/conversation-api'
import { conversationKeys } from '../api/conversation-query-keys'
import { getLastSeq } from './conversation'
import { findConversation } from './conversation-cache'
import {
  type History,
  addNewerPage,
  getNewestSeq,
  startHistory,
} from './history'
import type { Conversation } from './types'

/** How many messages before the first unread one come with it, so the person sees the context. */
const CONTEXT_COUNT = 10

type ReadHistoryOptions = {
  conversationId: string
  queryClient: QueryClient
  signal: AbortSignal
}

/** Starts at the first unread message, or at the newest messages when everything is read. */
async function readFirstPage({
  conversationId,
  queryClient,
  signal,
}: ReadHistoryOptions): Promise<{ history: History; isComplete: boolean }> {
  const conversation = queryClient.getQueryData<Conversation>(
    conversationKeys.detail(conversationId)
  )

  if (!conversation?.unreadCount) {
    const { items, hasMore } = await conversationApi.getMessages(
      conversationId,
      { signal }
    )

    return { history: startHistory(items, hasMore), isComplete: true }
  }

  const afterSeq = Math.max(conversation.lastReadSeq - CONTEXT_COUNT, 0)
  const { items, hasMore } = await conversationApi.getMessages(conversationId, {
    afterSeq,
    signal,
  })

  return {
    history: startHistory(items, afterSeq > 0),
    isComplete: !hasMore,
  }
}

function getLastKnownSeq({
  conversationId,
  queryClient,
}: ReadHistoryOptions): number {
  const known = findConversation(queryClient, conversationId)

  return known ? getLastSeq(known) : 0
}

/**
 * The first call reads a page, every later one only what is missing after the newest message. So a
 * refetch is the way to catch up, and it keeps the older pages. Every page is shown at once.
 */
export async function readHistory(
  options: ReadHistoryOptions
): Promise<History> {
  const { conversationId, queryClient, signal } = options
  const queryKey = conversationKeys.history(conversationId)
  const getKnown = () => queryClient.getQueryData<History>(queryKey)

  let history = getKnown()
  let isComplete = false

  if (!history) {
    const first = await readFirstPage(options)
    signal.throwIfAborted()
    history = first.history
    isComplete = first.isComplete
  }

  // A message can come while the first page is on its way. There is no history yet that could keep it,
  // but the chat knows about it.
  while (!isComplete || getNewestSeq(history) < getLastKnownSeq(options)) {
    queryClient.setQueryData<History>(queryKey, history)
    const page = await conversationApi.getMessages(conversationId, {
      afterSeq: getNewestSeq(history),
      signal,
    })
    signal.throwIfAborted()
    // Events and older pages can have changed it in the meantime.
    history = addNewerPage(getKnown() ?? history, page)
    if (page.items.length === 0) break
    isComplete = !page.hasMore && history.ahead.length === 0
  }

  return history
}
