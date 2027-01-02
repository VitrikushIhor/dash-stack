'use client'

import { useQueryStates } from 'nuqs'
import { requestsSearchParams } from './search-params'

/** The server loads both lists, so it does not render the page again for another tab (`shallow`). */
export function useRequestsSearchParams() {
  return useQueryStates(requestsSearchParams, {
    history: 'push',
    shallow: true,
  })
}
