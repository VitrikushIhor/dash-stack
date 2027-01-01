import type {
  CefrLevel,
  Interest,
  Language,
  SearchPartnersData,
} from '@/shared/api/social-api'

export type { Partner, PartnerPage } from '@/shared/api/social-api'

export type Speakers = NonNullable<SearchPartnersData['query']['speakers']>

export const SPEAKERS = {
  NATIVE: 'native',
  ALL: 'all',
} as const satisfies Record<string, Speakers>

export type PartnerFilters = {
  speakers: Speakers
  language: Language
  level: CefrLevel | null
  interest: Interest | null
}
