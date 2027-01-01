import { type HttpClient } from '@/shared/api'
import {
  type GetPartnerData,
  type SearchPartnersData,
  socialApi,
} from '@/shared/api/social-api'
import type { Partner, PartnerFilters, PartnerPage } from '../model/types'

const PARTNERS_PATH: SearchPartnersData['url'] = '/v1/partners'

const getPartnerPath = ({ userId }: GetPartnerData['path']) =>
  `${PARTNERS_PATH}/${encodeURIComponent(userId)}`

type SearchOptions = {
  cursor: string | null
  signal?: AbortSignal
}

export const createPartnerApi = (client: HttpClient) => ({
  search: (
    { speakers, language, level, interest }: PartnerFilters,
    { cursor, signal }: SearchOptions
  ): Promise<PartnerPage> => {
    const params: SearchPartnersData['query'] = {
      speakers,
      language,
      level: level ?? undefined,
      interest: interest ?? undefined,
      cursor: cursor ?? undefined,
    }

    return client.get<PartnerPage>(PARTNERS_PATH, {
      params,
      signal,
      cache: 'no-store',
    })
  },
  getOne: (userId: string): Promise<Partner> =>
    client.get<Partner>(getPartnerPath({ userId }), { cache: 'no-store' }),
})

export type PartnerApi = ReturnType<typeof createPartnerApi>

export const partnerApi = createPartnerApi(socialApi)
