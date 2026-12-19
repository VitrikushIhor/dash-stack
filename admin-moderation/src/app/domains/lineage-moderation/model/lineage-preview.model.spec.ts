import { describe, expect, it } from 'vitest'
import { LINEAGE_BLOCK_COPY } from './lineage-block-copy.model'
import { hiddenTestCount } from './lineage-preview.model'

describe('hiddenTestCount', () => {
  it.each([
    { total: 48, shown: 20, hasNextPage: true, expected: null },
    { total: 48, shown: 0, hasNextPage: true, expected: null },
    { total: 48, shown: 45, hasNextPage: false, expected: 3 },
    { total: 48, shown: 48, hasNextPage: false, expected: 0 },
    { total: 3, shown: 5, hasNextPage: false, expected: 0 },
  ])(
    'should return $expected for $shown of $total shown when hasNextPage is $hasNextPage',
    ({ total, shown, hasNextPage, expected }) => {
      expect(hiddenTestCount(total, shown, hasNextPage)).toBe(expected)
    }
  )
})

describe('LINEAGE_BLOCK_COPY', () => {
  it.each([
    { count: 48, expected: '48 tests will be blocked' },
    { count: 1, expected: '1 test will be blocked' },
  ])('should say "$expected" for $count tests', ({ count, expected }) => {
    expect(LINEAGE_BLOCK_COPY.willBeBlocked(count)).toBe(expected)
  })

  it('should describe the shown and hidden tests', () => {
    expect(LINEAGE_BLOCK_COPY.shownWithMore(20)).toBe('20 shown · more on next pages')
    expect(LINEAGE_BLOCK_COPY.shownWithHidden(45, 3)).toBe(
      '45 shown · 3 hidden (no permission or not published)'
    )
  })
})
