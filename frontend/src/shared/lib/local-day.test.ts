import { afterEach, describe, expect, it, vi } from 'vitest'
import { countDaysBetween, getLocalDay } from './local-day'

describe('local days', () => {
  afterEach(() => vi.unstubAllEnvs())

  it.each([
    ['Europe/Kyiv', '2027-01-02'],
    ['America/New_York', '2027-01-01'],
  ])('should use the time zone of the device: %s', (timeZone, day) => {
    vi.stubEnv('TZ', timeZone)

    expect(getLocalDay(new Date('2027-01-01T23:30:00Z'))).toBe(day)
  })

  it.each([
    ['2027-01-02', '2027-01-02', 0],
    ['2026-12-31', '2027-01-02', 2],
    ['2027-03-27', '2027-03-29', 2],
  ])('should count the days from %s to %s', (from, to, days) => {
    expect(countDaysBetween(from, to)).toBe(days)
  })
})
