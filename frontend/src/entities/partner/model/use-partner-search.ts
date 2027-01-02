'use client'

import {
  type InfiniteData,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { isCursorRejected } from '@/shared/api/social-api'
import { partnerApi } from '../api/partner-api'
import { getLimitedWaitSeconds, isSearchLimited } from './partner-search-errors'
import { partnerSearchOptions } from './partner-search-options'
import type { PartnerFilters, PartnerPage } from './types'
import { toUniquePartners } from './unique-partners'

const STALE_TIME_MS = 5 * 60_000
const MS_PER_SECOND = 1000

const selectPartners = ({ pages }: InfiniteData<PartnerPage>) =>
  toUniquePartners(pages)

/**
 * Partner search by pages. Every page counts towards the limit of searches, and a refetch loads all
 * open pages again, so nothing is repeated on focus or after a failure. Only a limited search runs
 * again by itself, after the time that the service asks for.
 */
export function usePartnerSearch(filters: PartnerFilters) {
  const queryClient = useQueryClient()
  const options = partnerSearchOptions(filters, partnerApi)

  const query = useInfiniteQuery({
    ...options,
    select: selectPartners,
    staleTime: STALE_TIME_MS,
    refetchOnWindowFocus: false,
    // The server has just sent the first page, and a refetch would replace it with old pages.
    refetchOnMount: false,
    // Without a connection the search fails at once instead of waiting without a message.
    networkMode: 'always',
    retry: (_failureCount, error) => isSearchLimited(error),
    retryDelay: (failedRetries, error) =>
      isSearchLimited(error)
        ? getLimitedWaitSeconds(failedRetries, error) * MS_PER_SECOND
        : 0,
  })

  const { failureCount, failureReason, isFetching, fetchNextPage } = query

  /** The answer is true when the search had to start again from the first page. */
  const loadMore = async (): Promise<boolean> => {
    const { error } = await fetchNextPage()
    if (!isCursorRejected(error)) return false

    void queryClient.resetQueries({ queryKey: options.queryKey, exact: true })

    return true
  }

  return {
    people: query.data,
    error: query.error,
    hasMore: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    hasLoadMoreFailed: query.isFetchNextPageError,
    /** Seconds of the current wait; null when the search is not limited */
    limitedSeconds:
      isFetching && isSearchLimited(failureReason)
        ? getLimitedWaitSeconds(failureCount - 1, failureReason)
        : null,
    search: query.refetch,
    loadMore,
  }
}
