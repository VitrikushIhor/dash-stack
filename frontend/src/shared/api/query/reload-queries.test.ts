import {
  InfiniteQueryObserver,
  QueryClient,
  QueryObserver,
} from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reloadQueries } from './reload-queries'

const KEY = ['chats']

function createDeferred<T>() {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((done) => {
    resolve = done
  })

  return { promise, resolve }
}

describe('reloadQueries', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
  })

  it('should read again after the first load that is on its way', async () => {
    const first = createDeferred<string>()
    const queryFn = vi
      .fn<() => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValue('new')
    const observer = new QueryObserver(queryClient, { queryKey: KEY, queryFn })
    const stop = observer.subscribe(() => undefined)

    reloadQueries(queryClient, KEY)
    expect(queryFn).toHaveBeenCalledOnce()

    first.resolve('old')
    await vi.waitFor(() => expect(observer.getCurrentResult().data).toBe('new'))
    expect(queryFn).toHaveBeenCalledTimes(2)
    stop()
  })

  it('should keep a next page that is on its way', async () => {
    const next = createDeferred<number>()
    const queryFn = vi
      .fn<(context: { pageParam: number }) => Promise<number>>()
      .mockImplementation(({ pageParam }) => Promise.resolve(pageParam))
      .mockResolvedValueOnce(1)
      .mockReturnValueOnce(next.promise)
    const observer = new InfiniteQueryObserver(queryClient, {
      queryKey: KEY,
      queryFn,
      initialPageParam: 1,
      getNextPageParam: (last: number) => last + 1,
    })
    const stop = observer.subscribe(() => undefined)
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().isSuccess).toBe(true)
    )

    void observer.fetchNextPage()
    reloadQueries(queryClient, KEY)
    next.resolve(2)

    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(4))
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().data?.pages).toEqual([1, 2])
    )
    stop()
  })
})
