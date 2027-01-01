import { describe, expect, it } from 'vitest'
import { matchLanguage } from './match-language'

describe('matchLanguage', () => {
  it('should put names that start with the search first', () => {
    const start = matchLanguage('German', 'ger')
    const word = matchLanguage('Swiss German', 'ger')
    const inside = matchLanguage('Niger', 'ger')

    expect(start).toBeGreaterThan(word)
    expect(word).toBeGreaterThan(inside)
    expect(inside).toBeGreaterThan(0)
    expect(matchLanguage('Polish', 'ger')).toBe(0)
  })

  it('should ignore case, accents and spaces around the search', () => {
    expect(matchLanguage('Volapük', ' VOLAPUK ')).toBeGreaterThan(0)
    expect(matchLanguage('Norwegian Bokmål', 'bokmal')).toBeGreaterThan(0)
  })
})
