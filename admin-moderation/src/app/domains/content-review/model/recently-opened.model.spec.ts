import { describe, expect, it } from 'vitest'
import {
  RECENTLY_OPENED_LIMIT,
  addRecentlyOpened,
  parseRecentlyOpened,
  type RecentlyOpenedItem,
} from './recently-opened.model'

function item(id: string, overrides: Partial<RecentlyOpenedItem> = {}): RecentlyOpenedItem {
  return { kind: 'test', id, openedAt: '2026-12-19T10:00:00.000Z', ...overrides }
}

describe('addRecentlyOpened', () => {
  it('should put the new item first', () => {
    expect(addRecentlyOpened([item('a')], item('b')).map(({ id }) => id)).toEqual(['b', 'a'])
  })

  it('should move a reopened test to the top instead of repeating it', () => {
    const items = [item('a'), item('b'), item('c')]
    const reopened = item('c', { openedAt: '2026-12-19T11:00:00.000Z' })
    expect(addRecentlyOpened(items, reopened)).toEqual([reopened, item('a'), item('b')])
  })

  it('should keep a test and a topic with the same ID apart', () => {
    const result = addRecentlyOpened([item('a')], item('a', { kind: 'topic' }))
    expect(result.map(({ kind }) => kind)).toEqual(['topic', 'test'])
  })

  it('should keep the known title when the same content is opened again', () => {
    const result = addRecentlyOpened([item('a', { title: 'Present perfect' })], item('a'))
    expect(result).toEqual([item('a', { title: 'Present perfect' })])
  })

  it(`should keep only the newest ${RECENTLY_OPENED_LIMIT} items`, () => {
    const items = Array.from({ length: RECENTLY_OPENED_LIMIT }, (_, index) => item(`id-${index}`))
    const result = addRecentlyOpened(items, item('newest'))
    expect(result).toHaveLength(RECENTLY_OPENED_LIMIT)
    expect(result[0]?.id).toBe('newest')
    expect(result.some(({ id }) => id === `id-${RECENTLY_OPENED_LIMIT - 1}`)).toBe(false)
  })
})

describe('parseRecentlyOpened', () => {
  it.each([
    { name: 'nothing stored', raw: null },
    { name: 'invalid JSON', raw: '{not json' },
    { name: 'an object instead of a list', raw: '{"kind":"test"}' },
    { name: 'an empty list', raw: '[]' },
  ])('should read $name as an empty list', ({ raw }) => {
    expect(parseRecentlyOpened(raw)).toEqual([])
  })

  it('should keep valid items and skip malformed ones', () => {
    const valid = item('a', { kind: 'topic', exerciseId: 'b', title: 'Talking about experiences' })
    const raw = JSON.stringify([
      valid,
      { kind: 'lesson', id: 'x', openedAt: valid.openedAt },
      { kind: 'test', id: '', openedAt: valid.openedAt },
      { kind: 'test', id: 'y', openedAt: 'not a date' },
      { kind: 'test', id: 'z', openedAt: valid.openedAt, title: 42 },
      'text',
      null,
    ])
    expect(parseRecentlyOpened(raw)).toEqual([valid])
  })

  it(`should read at most ${RECENTLY_OPENED_LIMIT} items`, () => {
    const raw = JSON.stringify(Array.from({ length: 15 }, (_, index) => item(`id-${index}`)))
    expect(parseRecentlyOpened(raw)).toHaveLength(RECENTLY_OPENED_LIMIT)
  })
})
