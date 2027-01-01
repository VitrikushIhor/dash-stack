'use client'

import { Loader2Icon } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import { type LanguageOption } from '@/entities/language-profile'
import { type Partner } from '@/entities/partner'
import { PARTNER_GRID_CLASS_NAME } from '../model/partner-grid'
import { type PartnerSearchState, SEEN_EVERYONE } from '../model/search-status'
import { useLoadMoreFocus } from '../model/use-load-more-focus'
import { PartnerCard } from './partner-card'
import { SearchLimitedNotice } from './search-limited-notice'

type PartnerListProps = {
  people: readonly Partner[]
  languages: readonly LanguageOption[]
  search: Pick<
    PartnerSearchState,
    | 'hasMore'
    | 'hasLoadMoreFailed'
    | 'isLoadingMore'
    | 'limitedSeconds'
    | 'loadMore'
  >
  onFocusLost: () => void
}

export function PartnerList({
  people,
  languages,
  search: {
    hasMore,
    hasLoadMoreFailed,
    isLoadingMore,
    limitedSeconds,
    loadMore,
  },
  onFocusLost,
}: PartnerListProps) {
  const { listRef, buttonRef, rememberEnd } = useLoadMoreFocus({
    count: people.length,
    isLoadingMore,
    onFocusLost,
  })

  const handleLoadMore = async () => {
    if (isLoadingMore) return

    rememberEnd()
    const hasRestarted = await loadMore()
    if (hasRestarted) onFocusLost()
  }

  return (
    <>
      <ul ref={listRef} className={PARTNER_GRID_CLASS_NAME}>
        {people.map((partner) => (
          <li key={partner.profile.userId}>
            <PartnerCard partner={partner} languages={languages} />
          </li>
        ))}
      </ul>
      {limitedSeconds !== null && (
        <SearchLimitedNotice seconds={limitedSeconds} />
      )}
      {hasLoadMoreFailed && (
        <p role='alert' className='text-destructive text-center text-sm'>
          Couldn’t load more people. Check your connection and try again.
        </p>
      )}
      <div className='flex justify-center'>
        {hasMore ? (
          <Button
            ref={buttonRef}
            variant='outline'
            // Not `disabled`: that would drop the focus of the keyboard.
            aria-disabled={isLoadingMore}
            aria-busy={isLoadingMore}
            className='aria-disabled:cursor-default aria-disabled:opacity-60'
            onClick={() => void handleLoadMore()}
          >
            {isLoadingMore && (
              <Loader2Icon className='animate-spin' aria-hidden='true' />
            )}
            {getButtonLabel(isLoadingMore, hasLoadMoreFailed)}
          </Button>
        ) : (
          <p className='text-muted-foreground text-sm'>{SEEN_EVERYONE}</p>
        )}
      </div>
    </>
  )
}

function getButtonLabel(isLoading: boolean, hasFailed: boolean): string {
  if (isLoading) return 'Loading…'

  return hasFailed ? 'Try again' : 'Load more people'
}
