import { describe, expect, it } from 'vitest'
import { ERROR_CODES } from '../../../shared/api'
import type { ResolveCaseErrorState } from '../model'
import { resolveCaseErrorState } from './resolve-case-store'

describe('resolveCaseErrorState', () => {
  it.each<[string | undefined, ResolveCaseErrorState]>([
    [ERROR_CODES.MODERATION_CASE_NOT_FOUND, 'not-found'],
    [ERROR_CODES.NOT_FOUND, 'not-found'],
    [ERROR_CODES.MODERATION_CASE_NOT_OPEN, 'not-open'],
    [ERROR_CODES.SELF_OPENED_CASE_RESOLUTION, 'self-opened'],
    [ERROR_CODES.SELF_OWNED_CASE_RESOLUTION, 'self-owned'],
    [ERROR_CODES.SENIOR_MODERATION_ROLE_REQUIRED_FOR_RESOLUTION, 'role-required'],
    [ERROR_CODES.MODERATION_ROLE_REQUIRED, 'role-required'],
    [ERROR_CODES.MODERATION_CASE_SCOPE_UNRESOLVABLE, 'scope-unresolvable'],
    [ERROR_CODES.NETWORK_ERROR, 'network'],
    [ERROR_CODES.TIMEOUT, 'network'],
    [undefined, 'network'],
  ])('should map %s to %s', (code, state) => {
    expect(resolveCaseErrorState(code)).toBe(state)
  })
})
