import { QUERY_KEYS } from '@/shared/api'
import type { PartnerFilters } from '../model/types'

export const partnerKeys = {
  all: [QUERY_KEYS.PARTNERS] as const,
  searches: () => [...partnerKeys.all, 'search'] as const,
  search: (filters: PartnerFilters) =>
    [...partnerKeys.searches(), filters] as const,
}
