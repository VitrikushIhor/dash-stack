import { describe, expect, it } from 'vitest'
import { formatRelativeTime } from './relative-time'

const NOW = new Date('2026-12-19T12:00:00Z')

function ago(ms: number): Date {
  return new Date(NOW.getTime() - ms)
}

describe('formatRelativeTime', () => {
  it.each([
    { name: 'seconds ago', value: ago(30_000), expected: 'Just now' },
    { name: 'the future', value: ago(-60_000), expected: 'Just now' },
    { name: '1 minute ago', value: ago(60_000), expected: '1 minute ago' },
    { name: '5 minutes ago', value: ago(5 * 60_000), expected: '5 minutes ago' },
    { name: '2 hours ago', value: ago(2 * 3_600_000 + 60_000), expected: '2 hours ago' },
    { name: '1 day ago', value: ago(25 * 3_600_000), expected: 'Yesterday' },
    { name: '3 days ago', value: ago(3 * 86_400_000), expected: '3 days ago' },
    { name: '2 months ago', value: ago(61 * 86_400_000), expected: '2 months ago' },
    { name: '1 year ago', value: ago(400 * 86_400_000), expected: 'Last year' },
  ])('should read $name as "$expected"', ({ value, expected }) => {
    expect(formatRelativeTime(value, NOW)).toBe(expected)
  })
})
