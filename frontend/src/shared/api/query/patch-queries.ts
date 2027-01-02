import { type QueryClient, type QueryKey } from '@tanstack/react-query'

/**
 * Changes the data of every query under the key. A next page that is on its way would bring the old
 * pages back, because TanStack Query adds it to the pages from the start of the fetch. So the change
 * is made once more when that fetch succeeds. A fetch that starts later already knows the change.
 *
 * `update` returns the same object when it has nothing to change.
 */
export function patchQueries<Data>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  update: (data: Data) => Data
): void {
  const cache = queryClient.getQueryCache()

  const patch = (key: QueryKey) => {
    const data = queryClient.getQueryData<Data>(key)
    if (data === undefined) return

    const next = update(data)
    if (next !== data) queryClient.setQueryData<Data>(key, next)
  }

  for (const query of cache.findAll({ queryKey })) {
    patch(query.queryKey)
    if (query.state.fetchStatus === 'idle') continue

    const stop = cache.subscribe((event) => {
      if (event.query !== query) return
      if (event.type === 'removed') return stop()
      if (event.type !== 'updated') return

      const { action } = event
      const hasArrived = action.type === 'success' && !action.manual
      const isOver =
        action.type === 'fetch' || query.state.fetchStatus === 'idle'
      if (hasArrived || isOver) stop()
      if (hasArrived) patch(query.queryKey)
    })
  }
}
