'use client'

import { useRef } from 'react'
import { ApiError } from '@/shared/api'
import { ErrorCode } from '@/shared/api/social-api'
import {
  type LanguageOption,
  type LanguageProfile,
  ProfileRequiredState,
} from '@/entities/language-profile'
import { usePartnerSearch } from '@/entities/partner'
import { getSearchStatus } from '../model/search-status'
import { usePartnerFilters } from '../model/use-partner-filters'
import { NoPartnersState } from './no-partners-state'
import { PartnerFiltersCard } from './partner-filters-card'
import { PartnerList } from './partner-list'
import { PartnerListSkeleton } from './partner-list-skeleton'
import { PartnersLoadFailed } from './partners-load-failed'
import { SearchLimitedNotice } from './search-limited-notice'

type PartnerSearchProps = {
  learningLanguage: LanguageProfile['learningLanguage']
  languages: readonly LanguageOption[]
}

export function PartnerSearch({
  learningLanguage,
  languages,
}: PartnerSearchProps) {
  const { filters, change, showAll, isShowingAll } =
    usePartnerFilters(learningLanguage)
  const partnerSearch = usePartnerSearch(filters)
  const resultsRef = useRef<HTMLElement>(null)

  // The pressed button leaves the page, so focus moves to a place that stays.
  const focusResults = () => resultsRef.current?.focus({ preventScroll: true })

  const renderResults = () => {
    const { people, error, limitedSeconds, search } = partnerSearch

    if (people?.length) {
      return (
        <PartnerList
          people={people}
          languages={languages}
          search={partnerSearch}
          onFocusLost={focusResults}
        />
      )
    }
    if (people) {
      return (
        <NoPartnersState
          onShowAll={
            isShowingAll
              ? undefined
              : () => {
                  showAll()
                  focusResults()
                }
          }
        />
      )
    }
    if (limitedSeconds !== null) {
      return <SearchLimitedNotice seconds={limitedSeconds} />
    }
    if (
      error instanceof ApiError &&
      error.code === ErrorCode.PROFILE_REQUIRED
    ) {
      return <ProfileRequiredState />
    }
    if (error) {
      return (
        <PartnersLoadFailed
          onRetry={() => {
            void search()
            focusResults()
          }}
        />
      )
    }

    return <PartnerListSkeleton />
  }

  return (
    <>
      <PartnerFiltersCard
        filters={filters}
        languages={languages}
        onChange={change}
      />
      <section
        ref={resultsRef}
        tabIndex={-1}
        aria-label='Results'
        className='space-y-6 outline-none'
      >
        <p role='status' className='sr-only'>
          {getSearchStatus(partnerSearch)}
        </p>
        {renderResults()}
      </section>
    </>
  )
}
