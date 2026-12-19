import { ERROR_CODES, isRoleErrorCode } from '../../../shared/api'
import type { RoleErrorState } from '../model'

/**
 * Backend code → role dialog state (m18, design README "Error codes and copy"). Anything without
 * its own copy is shown as "Couldn’t reach the server" with Retry: the same key makes the retry
 * safe, so a role is never changed twice.
 */
export function roleErrorState(code: string | undefined): RoleErrorState {
  switch (code) {
    case ERROR_CODES.PLATFORM_ROLE_REVISION_CONFLICT:
      return 'revision-conflict'
    case ERROR_CODES.LAST_PLATFORM_ADMIN:
      return 'last-admin'
    case ERROR_CODES.PLATFORM_ROLE_TARGET_NOT_FOUND:
    case ERROR_CODES.NOT_FOUND:
      return 'target-not-found'
    case ERROR_CODES.INVALID_PLATFORM_ROLE_CHANGE:
    case ERROR_CODES.INVALID_PLATFORM_ROLE_REVOCATION:
    case ERROR_CODES.BAD_REQUEST:
      return 'not-allowed'
    default:
      return isRoleErrorCode(code) ? 'admin-required' : 'network'
  }
}
