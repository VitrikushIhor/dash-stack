import { QueryClient, infiniteQueryOptions } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { patchQueries } from './patch-queries'

type Page = { items: string[]; next: number | null }
type Pages = { pages: Page[]; pageParams: (number | null)[] }

const KEY = ['list']

function setup() {
  const queryClient = new QueryClient()
  const load = vi.fn<() => Promise<Page>>()
  const options = infiniteQueryOptions({
    queryKey: KEY,
    queryFn: load,
    initialPageParam: null as number | null,
    getNextPageParam: ({ next }: Page) => next,
    retry: false,
  })
  queryClient.setQueryData(options.queryKey, {
    pages: [{ items: ['old'], next: 1 }],
    pageParams: [null],
  })

  const startNextPage = () => {
    const { promise, resolve, reject } = Promise.withResolvers<Page>()
    load.mockReturnValueOnce(promise)
    const query = queryClient.getQueryCache().find({ queryKey: KEY })
    const fetched = queryClient
      .fetchInfiniteQuery({ ...options, pages: 2, staleTime: 0 })
      .catch(() => undefined)

    return { resolve, reject, fetched, query }
  }

  return {
    queryClient,
    load,
    startNextPage,
    read: () =>
      queryClient.getQueryData<Pages>(KEY)?.pages.flatMap(({ items }) => items),
  }
}

const update = vi.fn((data: Pages): Pages => {
  const isOld = data.pages.some(({ items }) => items.includes('old'))
  if (!isOld) return data

  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) => (item === 'old' ? 'new' : item)),
    })),
  }
})

describe('patchQueries', () => {
  it('should change the data again when a fetch on its way brings the old data', async () => {
    const { queryClient, load, startNextPage, read } = setup()
    const { resolve, fetched } = startNextPage()
    load.mockResolvedValueOnce({ items: ['second'], next: null })

    patchQueries(queryClient, KEY, update)
    expect(read()).toEqual(['new'])
    resolve({ items: ['old'], next: 1 })
    await fetched

    expect(read()).toEqual(['new', 'second'])
  })

  it('should not change what a later fetch brings', async () => {
    const { queryClient, startNextPage, read } = setup()
    const first = startNextPage()
    patchQueries(queryClient, KEY, update)
    first.reject(new Error('Failed'))
    await first.fetched

    const second = startNextPage()
    second.resolve({ items: ['old'], next: null })
    await second.fetched

    expect(read()).toEqual(['old'])
  })

  it('should forget the change when the query is removed', async () => {
    const { queryClient, startNextPage } = setup()
    startNextPage()
    patchQueries(queryClient, KEY, update)

    queryClient.removeQueries({ queryKey: KEY })

    expect(queryClient.getQueryCache().hasListeners()).toBe(false)
  })

  it('should keep the state of a query without a change', () => {
    const { queryClient } = setup()
    const before = queryClient.getQueryState(KEY)

    patchQueries<Pages>(queryClient, KEY, (data) => data)

    expect(queryClient.getQueryState(KEY)).toBe(before)
  })
})
