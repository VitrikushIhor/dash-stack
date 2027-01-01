import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import { partnerKeys } from '../api/partner-query-keys'
import type { Partner, PartnerPage } from './types'

/** What is between me and a partner. */
export type PartnerContact = Pick<
  Partner,
  'request' | 'conversationId' | 'nextRequestAt'
>

/**
 * Shows the new state on the cards of this person in every loaded search. Searching again would
 * count towards the limit of searches and could move people while I look at them.
 */
export function updatePartnerContact(
  queryClient: QueryClient,
  userId: string,
  { request, conversationId, nextRequestAt }: PartnerContact
): void {
  const update = (partner: Partner): Partner =>
    partner.profile.userId === userId
      ? { ...partner, request, conversationId, nextRequestAt }
      : partner

  queryClient.setQueriesData<InfiniteData<PartnerPage>>(
    { queryKey: partnerKeys.searches() },
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.map(update),
        })),
      }
  )
}
