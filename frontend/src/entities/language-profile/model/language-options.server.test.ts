import { describe, expect, it } from 'vitest'
import { Language } from '@/shared/api/social-api'
import { getLanguageOptions } from './language-options.server'

describe('getLanguageOptions', () => {
  const options = getLanguageOptions()

  it('should give every language its own English name', () => {
    expect(options).toHaveLength(Object.keys(Language).length)
    expect(new Set(options.map(({ name }) => name)).size).toBe(options.length)
    expect(options.filter(({ code, name }) => code === name)).toEqual([])
    expect(options).toContainEqual({ code: 'uk', name: 'Ukrainian' })
  })

  it('should sort the names', () => {
    const names = options.map(({ name }) => name)

    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')))
  })
})
