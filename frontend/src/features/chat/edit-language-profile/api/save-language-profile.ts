import { ApiError } from '@/shared/api'
import {
  type LanguageProfile,
  type LanguageProfileInput,
  languageProfileApi,
} from '@/entities/language-profile'

const TIME_ZONE_FIELD: keyof LanguageProfileInput = 'timeZone'

function isTimeZoneRejected(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.fieldErrors.some(({ field }) => field === TIME_ZONE_FIELD)
  )
}

/**
 * Saves the profile with the current time zone of the browser. The form does not show the time
 * zone, so when the service does not know it, the profile is saved once more without it.
 */
export async function saveLanguageProfile(
  profile: Omit<LanguageProfileInput, 'timeZone'>
): Promise<LanguageProfile> {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions()

  try {
    return await languageProfileApi.saveMine({
      ...profile,
      timeZone: timeZone ?? null,
    })
  } catch (error) {
    if (!isTimeZoneRejected(error)) throw error

    return languageProfileApi.saveMine({ ...profile, timeZone: null })
  }
}
