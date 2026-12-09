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

  it('should_reject_a_role_change_response_for_a_different_account', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              changeLearningPlatformRole: {
                targetUserId: 'user-2',
                role: 'MODERATOR',
                revision: 4,
                changed: true,
              },
            },
          }),
          { headers: { 'Content-Type': 'application/json' } }
        )
      )
    )

    await expect(
      platformRoleManagementApi.change({
        targetUserId: 'user-1',
        role: 'MODERATOR',
        expectedRevision: null,
        reason: 'Approved role assignment',
        confirmation: 'CONFIRM_PLATFORM_ROLE_CHANGE',
        idempotencyKey: 'operation-1',
      })
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
})
