import { infiniteQueryOptions } from '@tanstack/react-query'
import type { PartnerApi } from '../api/partner-api'
import { partnerKeys } from '../api/partner-query-keys'
import type { PartnerFilters } from './types'

/** The server and the browser share these options, so the browser finds the page of the server. */
export const partnerSearchOptions = (
  filters: PartnerFilters,
  api: PartnerApi
) =>
  infiniteQueryOptions({
    queryKey: partnerKeys.search(filters),
    queryFn: ({ pageParam, signal }) =>
      api.search(filters, { cursor: pageParam, signal }),
    initialPageParam: null as string | null,
    getNextPageParam: ({ nextCursor }) => nextCursor,
  })
