import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import { chatRequestKeys } from '../api/chat-request-query-keys'
import type { RequestPage } from './types'

/** Takes an answered request out of the lists at once, before they are read again. */
export function removeRequest(queryClient: QueryClient, id: string): void {
  queryClient.setQueriesData<InfiniteData<RequestPage>>(
    { queryKey: chatRequestKeys.all },
    (data) => {
      const isListed = data?.pages.some(({ items }) =>
        items.some((request) => request.id === id)
      )
      if (!data || !isListed) return data

      return {
        ...data,
        pages: data.pages.map(({ items, nextCursor, totalCount }) => ({
          items: items.filter((request) => request.id !== id),
          nextCursor,
          totalCount: totalCount - 1,
        })),
      }
    }
  )
}
