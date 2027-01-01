import { createLoader } from 'nuqs/server'
import { describe, expect, it } from 'vitest'
import { partnerSearchParams } from './search-params'
import { toPartnerFilters } from './to-partner-filters'

const load = createLoader(partnerSearchParams)
const DEFAULTS = {
  speakers: 'native',
  language: 'uk',
  level: null,
  interest: null,
}

describe('toPartnerFilters', () => {
  it.each([
    ['nothing', ''],
    ['unknown values', '?speakers=robots&language=xx&level=Z9&interest=CHESS'],
    ['empty values', '?speakers=&language=&level=&interest='],
    ['values in another case', '?speakers=ALL&language=EN&interest=books'],
  ])('should use the defaults for %s', (_name, search) => {
    expect(toPartnerFilters(load(search), 'uk')).toEqual(DEFAULTS)
  })

  it('should read every filter', () => {
    expect(
      toPartnerFilters(
        load('?speakers=all&language=en&level=B1&interest=BOOKS'),
        'uk'
      )
    ).toEqual({
      speakers: 'all',
      language: 'en',
      level: 'B1',
      interest: 'BOOKS',
    })
  })

  it('should ignore an unknown level of learners', () => {
    expect(toPartnerFilters(load('?speakers=all&level=Z9'), 'uk')).toEqual({
      ...DEFAULTS,
      speakers: 'all',
    })
  })

  it('should leave out a level for native speakers', () => {
    expect(toPartnerFilters(load('?level=B1'), 'uk')).toEqual(DEFAULTS)
  })
})
