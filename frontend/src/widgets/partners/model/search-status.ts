import { type usePartnerSearch } from '@/entities/partner'

export type PartnerSearchState = ReturnType<typeof usePartnerSearch>

export const NO_MATCHES_TITLE = 'No one matches these filters'
export const SEEN_EVERYONE = 'You have seen everyone who matches.'
export const LIMITED_TITLE = 'You are searching very fast'

export function getLimitedDescription(seconds: number): string {
  const unit = seconds === 1 ? 'second' : 'seconds'

  return `Wait ${seconds} ${unit}, then we load the next results.`
}

/** What a screen reader says after a change. Failures are alerts and speak for themselves. */
export function getSearchStatus({
  people,
  error,
  hasMore,
  limitedSeconds,
}: Pick<
  PartnerSearchState,
  'people' | 'error' | 'hasMore' | 'limitedSeconds'
>): string {
  if (limitedSeconds !== null) {
    return `${LIMITED_TITLE}. ${getLimitedDescription(limitedSeconds)}`
  }
  if (!people) return error ? '' : 'Loading partners'
  if (people.length === 0) return NO_MATCHES_TITLE

  const count = `${people.length} ${people.length === 1 ? 'person' : 'people'} shown.`

  return hasMore ? count : `${count} ${SEEN_EVERYONE}`
}
