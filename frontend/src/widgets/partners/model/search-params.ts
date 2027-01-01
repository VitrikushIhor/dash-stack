import { parseAsStringEnum } from 'nuqs/server'
import { Interest, Language } from '@/shared/api/social-api'
import { CEFR_LEVELS } from '@/entities/language-profile'
import { SPEAKERS } from '@/entities/partner'

/** A value that is not in the list counts as missing. */
export const partnerSearchParams = {
  speakers: parseAsStringEnum(Object.values(SPEAKERS)).withDefault(
    SPEAKERS.NATIVE
  ),
  language: parseAsStringEnum(Object.values(Language)),
  level: parseAsStringEnum(CEFR_LEVELS),
  interest: parseAsStringEnum(Object.values(Interest)),
}
