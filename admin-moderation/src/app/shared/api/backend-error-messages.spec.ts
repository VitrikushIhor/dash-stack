/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BACKEND_MESSAGE_CODES, resolveErrorCode } from './backend-error-messages'
import { ERROR_CODES } from './error-codes'

describe('resolveErrorCode', () => {
  it.each([
    [
      'FORBIDDEN',
      'Platform administrator role required for private content',
      'PRIVATE_REVIEW_REQUIRES_ADMIN',
    ],
    [
      'BAD_REQUEST',
      'Moderation review reason must be 8 to 500 characters',
      'INVALID_MODERATION_REVIEW_REASON',
    ],
    [
      'FORBIDDEN',
      'Staff cannot review retained content related to their own case',
      'SELF_MODERATION_REVIEW',
    ],
    ['FORBIDDEN', 'Learning platform moderation role required', 'MODERATION_ROLE_REQUIRED'],
  ])(
    'should_map_%s_with_a_known_backend_message_to_its_specific_code',
    (code, message, expected) => {
      expect(resolveErrorCode(code, message)).toBe(expected)
    }
  )

  it('should_keep_the_generic_code_for_an_unknown_message', () => {
    expect(resolveErrorCode(ERROR_CODES.NOT_FOUND, 'Learning test not found')).toBe('NOT_FOUND')
  })

  it('should_keep_a_specific_code_that_arrives_as_the_extension_code', () => {
    expect(resolveErrorCode(ERROR_CODES.SELF_MODERATION_REVIEW, 'Rejected')).toBe(
      'SELF_MODERATION_REVIEW'
    )
  })

  it('should_keep_an_undefined_code_for_an_unknown_message', () => {
    expect(resolveErrorCode(undefined, 'Request failed.')).toBeUndefined()
  })
})

describe('BACKEND_MESSAGE_CODES', () => {
  const backendErrors = readFileSync(
    resolve(process.cwd(), '../backend/src/learning/domain/constant/learning-errors.ts'),
    'utf8'
  )

  it.each([...BACKEND_MESSAGE_CODES.keys()])(
    'should_find_the_message_%j_in_the_backend_learning_errors',
    (message) => {
      expect(backendErrors).toContain(message)
    }
  )
})
