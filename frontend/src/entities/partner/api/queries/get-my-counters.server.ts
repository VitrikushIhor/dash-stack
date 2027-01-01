import 'server-only'
import { socialServerApi } from '@/shared/api/server'
import type { Counters, GetMyCountersData } from '@/shared/api/social-api'
import { createServerQuery } from '@/shared/lib/server'

const MY_COUNTERS_PATH: GetMyCountersData['url'] = '/v1/me/counters'

export const getMyCounters = createServerQuery(
  'getMyCounters',
  (): Promise<Counters> =>
    socialServerApi.get<Counters>(MY_COUNTERS_PATH, { cache: 'no-store' })
)
