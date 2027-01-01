import { QueryClient, hydrate } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import { socialServerApi } from '@/shared/api/server'
import type { PartnerFilters } from '../../model/types'
import { partnerKeys } from '../partner-query-keys'
import { getPartner } from './get-partner.server'
import { prefetchPartnerSearch } from './prefetch-partner-search.server'

vi.mock('@/shared/api/server', () => ({ socialServerApi: { get: vi.fn() } }))

const FILTERS: PartnerFilters = {
  speakers: 'native',
  language: 'en',
  level: null,
  interest: null,
}
const get = vi.mocked(socialServerApi.get)

const failure = (statusCode: number, code: string) =>
  new ApiError(statusCode, 'Failed', {
    statusCode,
    message: 'Failed',
    error: 'Failed',
    code,
  })

function readHydrated(
  state: Awaited<ReturnType<typeof prefetchPartnerSearch>>
) {
  const browserClient = new QueryClient()
  hydrate(browserClient, state)

  return browserClient.getQueryData(partnerKeys.search(FILTERS))
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('prefetchPartnerSearch', () => {
  it('should give the browser the first page under the key of the filters', async () => {
    const page = { items: [], nextCursor: 'next' }
    get.mockResolvedValue(page)

    const state = await prefetchPartnerSearch(FILTERS)

    expect(readHydrated(state)).toEqual({ pages: [page], pageParams: [null] })
    expect(get).toHaveBeenCalledExactlyOnceWith(
      '/v1/partners',
      expect.objectContaining({
        params: {
          speakers: 'native',
          language: 'en',
          level: undefined,
          interest: undefined,
          cursor: undefined,
        },
        cache: 'no-store',
      })
    )
  })

  it('should search again for the next person with the same filters', async () => {
    get.mockResolvedValueOnce({ items: [], nextCursor: 'of the first person' })
    get.mockResolvedValueOnce({ items: [], nextCursor: 'of the second person' })

    await prefetchPartnerSearch(FILTERS)
    const second = await prefetchPartnerSearch(FILTERS)

    expect(get).toHaveBeenCalledTimes(2)
    expect(JSON.stringify(second)).not.toContain('of the first person')
  })

  it('should not give the search of one person to the next with other filters', async () => {
    get.mockResolvedValueOnce({ items: [], nextCursor: 'of the first person' })
    get.mockResolvedValueOnce({ items: [], nextCursor: 'of the second person' })

    await prefetchPartnerSearch({ ...FILTERS, language: 'de' })
    const second = await prefetchPartnerSearch(FILTERS)

    expect(second.queries).toHaveLength(1)
    expect(JSON.stringify(second)).not.toContain('of the first person')
  })

  it('should not wait for the limit on the server', async () => {
    get.mockRejectedValue(failure(429, 'RATE_LIMITED'))

    const state = await prefetchPartnerSearch(FILTERS)

    expect(get).toHaveBeenCalledOnce()
    expect(readHydrated(state)).toBeUndefined()
  })
})

describe('getPartner', () => {
  it('should read the partner by an escaped ID', async () => {
    const partner = { profile: { userId: 'a/b' } }
    get.mockResolvedValue(partner)

    await expect(getPartner('a/b')).resolves.toEqual({
      ok: true,
      data: { partner, missing: null },
    })
    expect(get).toHaveBeenCalledWith('/v1/partners/a%2Fb', {
      cache: 'no-store',
    })
  })

  it.each(['NOT_FOUND', 'PROFILE_REQUIRED'])(
    'should tell the page about %s',
    async (code) => {
      get.mockRejectedValue(failure(404, code))

      await expect(getPartner(code)).resolves.toEqual({
        ok: true,
        data: { partner: null, missing: code },
      })
    }
  )

  it('should fail on every other error', async () => {
    get.mockRejectedValue(failure(502, 'UPSTREAM_UNAVAILABLE'))

    await expect(getPartner('user-1')).resolves.toMatchObject({
      ok: false,
      error: { code: 'UNKNOWN' },
    })
  })
})
