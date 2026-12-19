import { describe, expect, it } from 'vitest'
import { insertionIndex, normalizeRoleReason, type RoleAssignment } from './platform-role.model'
import { shortUserId } from './platform-roles-copy.model'

const ROWS: readonly RoleAssignment[] = [
  { userId: 'b', role: 'MODERATOR', revision: 0 },
  { userId: 'd', role: 'PLATFORM_ADMIN', revision: 1 },
]

describe('platform role model', () => {
  it.each<[string, boolean, number | null]>([
    ['a', true, 0],
    ['c', true, 1],
    ['e', false, 2],
    ['e', true, null],
  ])('should place %s (more pages: %s) at %s', (userId, hasNextPage, index) => {
    expect(insertionIndex(ROWS, userId, hasNextPage)).toBe(index)
  })

  it.each([
    ['  Leaving the team.  ', 'Leaving the team.'],
    ['No longer\non the team.', 'No longer on the team.'],
    ['Tabs\tand\r\n\r\nbreaks', 'Tabs and breaks'],
  ])('should normalise the reason %j', (reason, expected) => {
    expect(normalizeRoleReason(reason)).toBe(expected)
  })

  it.each([
    ['e4b19c2d-7a05-4e83-b6f1-28d9c0a5e716', 'e4b19c2d…'],
    ['short', 'short'],
  ])('should shorten %s to %s', (userId, expected) => {
    expect(shortUserId(userId)).toBe(expected)
  })
})
