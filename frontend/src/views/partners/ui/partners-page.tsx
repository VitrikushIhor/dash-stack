import Link from 'next/link'
import { HydrationBoundary } from '@tanstack/react-query'
import { type SearchParams } from 'nuqs/server'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { getMyCounters } from '@/entities/chat-request/server'
import { ProfileRequiredState } from '@/entities/language-profile'
import {
  getLanguageOptions,
  getMyLanguageProfile,
} from '@/entities/language-profile/server'
import { prefetchPartnerSearch } from '@/entities/partner/server'
import { PartnerSearch, toPartnerFilters } from '@/widgets/partners'
import { partnerSearchParamsCache } from '@/widgets/partners/server'
import { LoadFailedState } from './load-failed-state'
import { PartnersLayout } from './partners-layout'

type PartnersPageProps = {
  searchParams: Promise<SearchParams>
}

export async function PartnersPage({ searchParams }: PartnersPageProps) {
  const [result, params] = await Promise.all([
    getMyLanguageProfile(),
    partnerSearchParamsCache.parse(searchParams),
  ])

  if (!result.ok) {
    return (
      <PartnersLayout>
        <LoadFailedState
          error={result.error}
          title='Couldn’t load partners'
          description='Check your connection and try again. Your filters are kept.'
        />
      </PartnersLayout>
    )
  }

  if (!result.data) {
    return (
      <PartnersLayout>
        <ProfileRequiredState />
      </PartnersLayout>
    )
  }

  const { learningLanguage } = result.data
  const [searchState, counters] = await Promise.all([
    prefetchPartnerSearch(toPartnerFilters(params, learningLanguage)),
    getMyCounters(),
  ])

  return (
    <PartnersLayout
      actions={
        <>
          <Button asChild variant='outline'>
            <Link href={ROUTES.partnersProfile}>Edit my profile</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href={ROUTES.partnersRequests}>
              {getRequestsLabel(counters.ok ? counters.data.openRequests : 0)}
            </Link>
          </Button>
        </>
      }
    >
      <HydrationBoundary state={searchState}>
        <PartnerSearch
          learningLanguage={learningLanguage}
          languages={getLanguageOptions()}
        />
      </HydrationBoundary>
    </PartnersLayout>
  )
}

/** Without a number when nothing waits, and also when the number could not be read. */
function getRequestsLabel(openRequests: number): string {
  return openRequests > 0 ? `Requests (${openRequests})` : 'Requests'
}
