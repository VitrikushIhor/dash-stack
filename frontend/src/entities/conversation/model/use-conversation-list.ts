'use client'

import {
  type InfiniteData,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { reloadQueries } from '@/shared/api'
import { isCursorRejected } from '@/shared/api/social-api'
import { conversationApi } from '../api/conversation-api'
import { conversationKeys } from '../api/conversation-query-keys'
import { byLatestChange, mergeConversation } from './conversation'
import { applyListedConversations } from './conversation-cache'
import type { Conversation, ConversationPage } from './types'

/** A chat can be in two pages when it got a message while one of them was on its way. */
function selectConversations({
  pages,
}: InfiniteData<ConversationPage>): Conversation[] {
  const chats = new Map<string, Conversation>()

  for (const chat of pages.flatMap(({ items }) => items)) {
    chats.set(chat.id, mergeConversation(chats.get(chat.id), chat))
  }

  return [...chats.values()].sort(byLatestChange)
}

/** My chats, the latest change first. Events move them, and every read corrects the events. */
export function useConversationList() {
  const queryClient = useQueryClient()
  const queryKey = conversationKeys.list()

  const query = useInfiniteQuery({
    queryKey,
    queryFn: async ({ client, pageParam, signal }) => {
      const page = await conversationApi.getList({ cursor: pageParam, signal })
      applyListedConversations(client, page.items)

      return page
    },
    initialPageParam: null as string | null,
    getNextPageParam: ({ nextCursor }) => nextCursor,
    select: selectConversations,
    refetchOnWindowFocus: 'always',
    // Without a connection the list fails at once instead of waiting without a message.
    networkMode: 'always',
    retry: false,
  })

  const loadMore = async (): Promise<void> => {
    // The next page takes the place of a reload that is on its way.
    const wasReloading = query.isFetching
    const { error } = await query.fetchNextPage()

    if (isCursorRejected(error)) {
      void queryClient.resetQueries({ queryKey, exact: true })
    } else if (wasReloading) {
      reloadQueries(queryClient, queryKey)
    }
  }

  return {
    conversations: query.data,
    hasFailed: query.isError && !query.data,
    hasMore: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    hasLoadMoreFailed: query.isFetchNextPageError,
    reload: query.refetch,
    loadMore,
  }
}
