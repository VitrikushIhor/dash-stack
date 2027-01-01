import {
  type DehydratedState,
  QueryClient,
  dehydrate,
} from '@tanstack/react-query'
import 'server-only'
import { handleQueryError } from '@/shared/api'
import { socialServerApi } from '@/shared/api/server'
import { partnerSearchOptions } from '../../model/partner-search-options'
import type { PartnerFilters } from '../../model/types'
import { createPartnerApi } from '../partner-api'

const partnerServerApi = createPartnerApi(socialServerApi)

/**
 * The first page of a search for hydration. Every call has its own QueryClient, so the result of
 * one person cannot reach another. After a failure the state is empty and the browser searches.
 */
export async function prefetchPartnerSearch(
  filters: PartnerFilters
): Promise<DehydratedState> {
  const queryClient = new QueryClient()

  try {
    await queryClient.fetchInfiniteQuery(
      partnerSearchOptions(filters, partnerServerApi)
    )
  } catch (error) {
    handleQueryError(error, 'searchPartners')
  }

  return dehydrate(queryClient)
}
