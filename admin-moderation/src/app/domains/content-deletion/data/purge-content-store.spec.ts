import { describe, expect, it } from 'vitest'
import { ERROR_CODES } from '../../../shared/api'
import type { PurgeErrorState } from '../model'
import { purgeErrorState } from './purge-content-store'

describe('purgeErrorState', () => {
  it.each<[string | undefined, PurgeErrorState]>([
    [ERROR_CODES.CONTENT_PURGE_UNDER_MODERATION, 'under-moderation'],
    [ERROR_CODES.CONTENT_PURGE_RETAINED_AS_EVIDENCE, 'retained-as-evidence'],
    [ERROR_CODES.CONTENT_PURGE_PINNED_IN_TOPIC, 'pinned-in-topic'],
    [ERROR_CODES.SELF_OWNED_CONTENT_PURGE, 'self-owned'],
    [ERROR_CODES.PLATFORM_ADMIN_ROLE_REQUIRED_FOR_PURGE, 'role-required'],
    [ERROR_CODES.PLATFORM_ADMIN_REQUIRED, 'role-required'],
    [ERROR_CODES.NOT_FOUND, 'not-found'],
    [ERROR_CODES.BAD_REQUEST, 'network'],
    [ERROR_CODES.NETWORK_ERROR, 'network'],
    [ERROR_CODES.TIMEOUT, 'network'],
    [undefined, 'network'],
  ])('should map %s to %s', (code, state) => {
    expect(purgeErrorState(code)).toBe(state)
  })
})
