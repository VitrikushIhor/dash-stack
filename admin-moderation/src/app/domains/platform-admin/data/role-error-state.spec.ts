import { describe, expect, it } from 'vitest'
import type { RoleErrorState } from '../model'
import { roleErrorState } from './role-error-state'

describe('roleErrorState', () => {
  it.each<[string | undefined, RoleErrorState]>([
    ['PLATFORM_ROLE_REVISION_CONFLICT', 'revision-conflict'],
    ['LAST_PLATFORM_ADMIN', 'last-admin'],
    ['PLATFORM_ROLE_TARGET_NOT_FOUND', 'target-not-found'],
    ['NOT_FOUND', 'target-not-found'],
    ['INVALID_PLATFORM_ROLE_CHANGE', 'not-allowed'],
    ['INVALID_PLATFORM_ROLE_REVOCATION', 'not-allowed'],
    ['BAD_REQUEST', 'not-allowed'],
    ['PLATFORM_ADMIN_REQUIRED', 'admin-required'],
    ['MODERATION_ROLE_REQUIRED', 'admin-required'],
    ['NETWORK_ERROR', 'network'],
    ['TIMEOUT', 'network'],
    [undefined, 'network'],
  ])('should map %s to %s', (code, state) => {
    expect(roleErrorState(code)).toBe(state)
  })
})
