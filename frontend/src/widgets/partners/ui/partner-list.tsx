'use client'

import { useLoadMoreFocus } from '@/shared/lib'
import { LoadMoreButton } from '@/shared/ui/load-more-button'
import { type LanguageOption } from '@/entities/language-profile'
import { type Partner, type PartnerContact } from '@/entities/partner'
import { SendRequestButton } from '@/features/chat/send-request'
import { PARTNER_GRID_CLASS_NAME } from '../model/partner-grid'
import { type PartnerSearchState, SEEN_EVERYONE } from '../model/search-status'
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
  onContactChange: (userId: string, contact: PartnerContact) => void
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
  onContactChange,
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
            <PartnerCard
              partner={partner}
              languages={languages}
              sendAction={
                <SendRequestButton
                  recipient={partner.profile}
                  onContactChange={(contact) =>
                    onContactChange(partner.profile.userId, contact)
                  }
                />
              }
            />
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
          <LoadMoreButton
            ref={buttonRef}
            label='Load more people'
            isLoading={isLoadingMore}
            hasFailed={hasLoadMoreFailed}
            onClick={() => void handleLoadMore()}
          />
        ) : (
          <p className='text-muted-foreground text-sm'>{SEEN_EVERYONE}</p>
        )}
      </div>
    </>
  )
}
