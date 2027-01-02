import { type QueryClient, type QueryKey } from '@tanstack/react-query'

/**
 * Reads every query under the key again. A first page or a next page that is on its way comes first:
 * a next page would be lost, and a first page can be older than the reason to read again.
 */
export function reloadQueries(
  queryClient: QueryClient,
  queryKey: QueryKey
): void {
  for (const query of queryClient.getQueryCache().findAll({ queryKey })) {
    const reload = () =>
      queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true })
    const { data, fetchStatus, fetchMeta } = query.state
    const isFirstLoad = data === undefined
    const mustWait =
      fetchStatus !== 'idle' && (isFirstLoad || fetchMeta?.fetchMore)

    if (mustWait) void query.promise?.then(reload, reload)
    else void reload()
  }
}
