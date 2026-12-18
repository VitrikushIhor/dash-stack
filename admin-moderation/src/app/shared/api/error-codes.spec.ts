import { describe, expect, it } from 'vitest'
import { ERROR_CODES, isRoleErrorCode, ROLE_ERROR_CODES } from './error-codes'

describe('error codes', () => {
  it('should_use_each_code_as_its_own_value', () => {
    for (const [key, value] of Object.entries(ERROR_CODES)) expect(value).toBe(key)
  })

  it.each(ROLE_ERROR_CODES)('should_recognise_%s_as_a_role_code', (code) => {
    expect(isRoleErrorCode(code)).toBe(true)
  })

  it.each([
    ERROR_CODES.SELF_MODERATION_REVIEW,
    ERROR_CODES.PRIVATE_REVIEW_REQUIRES_ADMIN,
    ERROR_CODES.UNAUTHORIZED,
    'SOMETHING_ELSE',
    undefined,
  ])('should_not_treat_%s_as_a_role_code', (code) => {
    expect(isRoleErrorCode(code)).toBe(false)
  })
})
