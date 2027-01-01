'use client'

import { type LanguageProfile } from '@/entities/language-profile'
import { type PartnerFilters, SPEAKERS } from '@/entities/partner'
import { toPartnerFilters } from './to-partner-filters'
import { usePartnerSearchParams } from './use-search-params'

export function usePartnerFilters(
  learningLanguage: LanguageProfile['learningLanguage']
) {
  const [params, setParams] = usePartnerSearchParams()
  const filters = toPartnerFilters(params, learningLanguage)

  const change = (next: Partial<PartnerFilters>) => {
    const isSame = Object.entries(next).every(
      ([name, value]) => filters[name as keyof PartnerFilters] === value
    )
    if (isSame) return

    // A level from before the switch must not come back with "All".
    void setParams('speakers' in next ? { level: null, ...next } : next)
  }

  const showAll = () =>
    change({ speakers: SPEAKERS.ALL, level: null, interest: null })

  const isShowingAll =
    filters.speakers === SPEAKERS.ALL && !filters.level && !filters.interest

  return { filters, change, showAll, isShowingAll }
}
