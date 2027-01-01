import { afterEach, describe, expect, it, vi } from 'vitest'
import { getNextRequestAt } from './next-request-at'

describe('getNextRequestAt', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('should count 30 days from sending, also over a change of the clock', () => {
    vi.stubEnv('TZ', 'Europe/Kyiv')

    expect(getNextRequestAt('2027-03-10T10:03:20.5+00:00')).toBe(
      '2027-04-09T10:03:20.500Z'
    )
  })
})
