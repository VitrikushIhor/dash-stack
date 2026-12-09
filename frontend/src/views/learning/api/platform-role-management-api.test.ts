import { afterEach, describe, expect, it, vi } from 'vitest'
import { platformRoleManagementApi } from './platform-role-management-api'

describe('platformRoleManagementApi', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([null, ''])(
    'should_reject_a_next_page_without_a_cursor',
    async (endCursor) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              data: {
                learningPlatformRoleAssignments: {
                  assignments: [],
                  endCursor,
                  hasNextPage: true,
                },
              },
            }),
            { headers: { 'Content-Type': 'application/json' } }
          )
        )
      )

      await expect(
        platformRoleManagementApi.list({ first: 50, afterUserId: null })
      ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
    }
  )
})
