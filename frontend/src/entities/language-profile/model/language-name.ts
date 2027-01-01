import type { LanguageOption } from './types'

export function getLanguageName(
  languages: readonly LanguageOption[],
  code: LanguageOption['code']
): string {
  return languages.find((language) => language.code === code)?.name ?? code
}
