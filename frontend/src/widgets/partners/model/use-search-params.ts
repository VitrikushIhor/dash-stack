'use client'

import { useQueryStates } from 'nuqs'
import { partnerSearchParams } from './search-params'

/**
 * Every change is a step in the history. The server does not render it again (`shallow`),
 * because that would be a second search for the same page.
 */
export function usePartnerSearchParams() {
  return useQueryStates(partnerSearchParams, {
    history: 'push',
    shallow: true,
  })
}
