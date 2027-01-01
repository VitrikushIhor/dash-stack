import { type inferParserType } from 'nuqs/server'
import { type LanguageProfile } from '@/entities/language-profile'
import { type PartnerFilters, SPEAKERS } from '@/entities/partner'
import { type partnerSearchParams } from './search-params'

/** Turns the values of the URL into filters that the service accepts. */
export function toPartnerFilters(
  {
    speakers,
    language,
    level,
    interest,
  }: inferParserType<typeof partnerSearchParams>,
  learningLanguage: LanguageProfile['learningLanguage']
): PartnerFilters {
  return {
    speakers,
    language: language ?? learningLanguage,
    // The level is about learners, so the service rejects it for native speakers.
    level: speakers === SPEAKERS.NATIVE ? null : level,
    interest,
  }
}
