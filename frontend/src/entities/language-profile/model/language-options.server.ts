import 'server-only'
import { Language } from '@/shared/api/social-api'
import type { LanguageOption } from './types'

const DISPLAY_LOCALE = 'en'

// Intl treats Twi as Akan, so the list would have two languages with the same name.
const NAME_EXCEPTIONS: Partial<Record<Language, string>> = { tw: 'Twi' }

/**
 * Every language with its English name, in alphabetical order. Node.js and browsers can have
 * different names for one code, so only the server asks Intl, and the browser gets the result.
 */
export function getLanguageOptions(): LanguageOption[] {
  const names = new Intl.DisplayNames([DISPLAY_LOCALE], { type: 'language' })

  return Object.values(Language)
    .map((code) => ({
      code,
      name: NAME_EXCEPTIONS[code] ?? names.of(code) ?? code,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, DISPLAY_LOCALE))
}
