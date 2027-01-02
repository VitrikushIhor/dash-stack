import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  formatDayAboveMessages,
  formatTime,
  formatTimeInList,
} from './chat-time'

const TODAY = '2027-01-02'

describe('chat time', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'Europe/Kyiv')
  })

  afterEach(() => vi.unstubAllEnvs())

  it.each([
    ['2027-01-02T12:02:00Z', '14:02', 'Today'],
    ['2027-01-03T00:30:00Z', '02:30', 'Today'],
    ['2027-01-01T22:30:00Z', '00:30', 'Today'],
    ['2027-01-01T21:30:00Z', 'Yesterday', 'Yesterday'],
    ['2026-12-28T12:00:00Z', 'Mon', 'Monday'],
    ['2026-12-26T12:00:00Z', '26 Dec 2026', '26 December 2026'],
  ])('should format %s', (value, inList, aboveMessages) => {
    expect(formatTimeInList(value, TODAY)).toBe(inList)
    expect(formatDayAboveMessages(value, TODAY)).toBe(aboveMessages)
  })

  it('should leave out the year of today', () => {
    const value = '2027-01-14T12:00:00Z'

    expect(formatTimeInList(value, '2027-03-01')).toBe('14 Jan')
    expect(formatDayAboveMessages(value, '2027-03-01')).toBe('14 January')
  })

  it('should show the time of the device', () => {
    vi.stubEnv('TZ', 'America/New_York')

    expect(formatTime('2027-01-02T12:02:00Z')).toBe('07:02')
  })
})
