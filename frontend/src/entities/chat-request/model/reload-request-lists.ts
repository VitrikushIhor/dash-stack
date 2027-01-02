import type { QueryClient } from '@tanstack/react-query'
import { chatRequestKeys } from '../api/chat-request-query-keys'

/** Reads the lists again. A next page that is on its way comes first, or it would be lost. */
export function reloadRequestLists(queryClient: QueryClient): void {
  const queries = queryClient
    .getQueryCache()
    .findAll({ queryKey: chatRequestKeys.all })

  for (const query of queries) {
    const reload = () =>
      queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true })
    const { fetchStatus, fetchMeta } = query.state
    const isLoadingMore = fetchStatus !== 'idle' && fetchMeta?.fetchMore

    if (isLoadingMore) void query.promise?.then(reload, reload)
    else void reload()
  }
}
