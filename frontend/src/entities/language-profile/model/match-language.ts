const MATCH_SCORE = { start: 1, word: 0.8, inside: 0.5, none: 0 } as const

function simplify(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/** Scores a language name for the search, so "ger" finds German before Algerian. */
export function matchLanguage(name: string, search: string): number {
  const text = simplify(name)
  const query = simplify(search.trim())

  if (text.startsWith(query)) return MATCH_SCORE.start
  if (text.includes(` ${query}`)) return MATCH_SCORE.word

  return text.includes(query) ? MATCH_SCORE.inside : MATCH_SCORE.none
}
