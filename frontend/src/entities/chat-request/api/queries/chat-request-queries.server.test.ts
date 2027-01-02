import { QueryClient, hydrate } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { socialServerApi } from '@/shared/api/server'
import type { RequestList, RequestPage } from '../../model/types'
import { chatRequestKeys } from '../chat-request-query-keys'
import { prefetchRequestLists } from './prefetch-request-lists.server'

vi.mock('@/shared/api/server', () => ({ socialServerApi: { get: vi.fn() } }))

const get = vi.mocked(socialServerApi.get)

const page = (totalCount: number): RequestPage => ({
  items: [],
  nextCursor: null,
  totalCount,
})

function readHydrated(
  state: Awaited<ReturnType<typeof prefetchRequestLists>>,
  list: RequestList
) {
  const browserClient = new QueryClient()
  hydrate(browserClient, state)

  return browserClient.getQueryData(chatRequestKeys.list(list))
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('prefetchRequestLists', () => {
  it('should give the browser the first page of both lists', async () => {
    get.mockImplementation(async (_path, options) =>
      page(options?.params?.box === 'incoming' ? 4 : 1)
    )

    const state = await prefetchRequestLists()

    expect(readHydrated(state, 'incoming')).toEqual({
      pages: [page(4)],
      pageParams: [null],
    })
    expect(readHydrated(state, 'outgoing')).toEqual({
      pages: [page(1)],
      pageParams: [null],
    })
  })

  it('should keep one list when the other fails', async () => {
    get.mockImplementation(async (_path, options) => {
      if (options?.params?.box === 'outgoing') throw new TypeError('Failed')

      return page(4)
    })

    const state = await prefetchRequestLists()

    expect(readHydrated(state, 'incoming')).toBeDefined()
    expect(readHydrated(state, 'outgoing')).toBeUndefined()
  })
})
