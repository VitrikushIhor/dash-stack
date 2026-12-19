import { describe, expect, it } from 'vitest'
import { formatCaseDate, formatCaseDateTime } from './resolve-case.model'

describe('resolve case dates', () => {
  it.each([
    ['2026-12-15T10:42:00.000Z', 'UTC', '15 Dec 2026, 10:42'],
    ['2026-12-15T08:05:00.000Z', 'Europe/Kyiv', '15 Dec 2026, 10:05'],
    ['2026-12-31T23:30:00.000Z', 'UTC', '31 Dec 2026, 23:30'],
  ])('should format %s in %s as the closed-at time', (iso, timeZone, expected) => {
    expect(formatCaseDateTime(iso, timeZone)).toBe(expected)
  })

  it.each([
    ['2027-01-14T10:42:00.000Z', 'UTC', '14 Jan 2027'],
    ['2027-01-14T23:30:00.000Z', 'Europe/Kyiv', '15 Jan 2027'],
  ])('should format %s in %s as the evidence date', (iso, timeZone, expected) => {
    expect(formatCaseDate(iso, timeZone)).toBe(expected)
  })
})
