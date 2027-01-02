'use client'

import {
  type InfiniteData,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { isCursorRejected } from '@/shared/api/social-api'
import { chatRequestApi } from '../api/chat-request-api'
import { reloadRequestLists } from './reload-request-lists'
import { requestListOptions } from './request-list-options'
import type { RequestList, RequestPage } from './types'

/** The server has just sent the first page, so the browser does not read it at once. */
const STALE_TIME_MS = 10_000

const selectRequests = ({ pages }: InfiniteData<RequestPage>) => ({
  requests: pages.flatMap(({ items }) => items),
  totalCount: pages.at(-1)?.totalCount ?? 0,
})

/**
 * My open requests. My other tabs get no event when I answer in one of them, so every return to the
 * tab reads the list again.
 */
export function useRequestList(list: RequestList) {
  const queryClient = useQueryClient()
  const options = requestListOptions(list, chatRequestApi)

  const query = useInfiniteQuery({
    ...options,
    select: selectRequests,
    staleTime: STALE_TIME_MS,
    refetchOnWindowFocus: 'always',
    // Without a connection the list fails at once instead of waiting without a message.
    networkMode: 'always',
    retry: false,
  })

  /** The answer is true when the list had to start again from the first page. */
  const loadMore = async (): Promise<boolean> => {
    // The next page takes the place of a reload that is on its way.
    const wasReloading = query.isFetching
    const { error } = await query.fetchNextPage()
    if (!isCursorRejected(error)) {
      if (wasReloading) reloadRequestLists(queryClient)

      return false
    }

    void queryClient.resetQueries({ queryKey: options.queryKey, exact: true })

    return true
  }

  return {
    requests: query.data?.requests,
    totalCount: query.data?.totalCount,
    hasFailed: query.isError && !query.data,
    hasMore: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    hasLoadMoreFailed: query.isFetchNextPageError,
    reload: query.refetch,
    loadMore,
  }
}
