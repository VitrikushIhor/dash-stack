import { describe, expect, it } from 'vitest'
import { PURGE_COPY } from './purge-content-copy.model'
import { formatPurgedAt, parsePurgeKind, purgeKindOf, type PurgeKind } from './purge-content.model'

describe('purge content model', () => {
  it.each<[string | undefined, PurgeKind]>([
    ['test', 'test'],
    ['topic', 'topic'],
    ['TOPIC', 'test'],
    ['lineage', 'test'],
    ['', 'test'],
    [undefined, 'test'],
  ])('should read the kind query %s as %s', (value, kind) => {
    expect(parsePurgeKind(value)).toBe(kind)
  })

  it.each<[string, PurgeKind | null]>([
    ['TEST', 'test'],
    ['TOPIC', 'topic'],
    ['LINEAGE', null],
  ])('should map the response target kind %s to %s', (targetKind, kind) => {
    expect(purgeKindOf(targetKind)).toBe(kind)
  })

  it.each([
    ['2026-12-15T11:05:00.000Z', 'UTC', '15 Dec 2026, 11:05'],
    ['2026-12-15T09:05:00.000Z', 'Europe/Kyiv', '15 Dec 2026, 11:05'],
  ])('should format %s in %s as the deleted-at time', (iso, timeZone, expected) => {
    expect(formatPurgedAt(iso, timeZone)).toBe(expected)
  })

  it.each([
    [4, 312, 'Deleted 4 tests and 312 attempts'],
    [1, 1, 'Deleted 1 test and 1 attempt'],
    [1, 0, 'Deleted 1 test and 0 attempts'],
  ])('should title a receipt with %i tests and %i attempts', (tests, attempts, title) => {
    expect(PURGE_COPY.receiptTitle(tests, attempts)).toBe(title)
  })
})
