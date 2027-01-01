import { QUERY_KEYS } from '@/shared/api'
import type { PartnerFilters } from '../model/types'

export const partnerKeys = {
  all: [QUERY_KEYS.PARTNERS] as const,
  search: (filters: PartnerFilters) =>
    [...partnerKeys.all, 'search', filters] as const,
}
