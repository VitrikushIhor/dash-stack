import { describe, expect, it } from 'vitest'
import { FieldErrorReason } from '@/shared/api/social-api'
import { getFieldErrorMessage, toFormErrors } from './language-profile-errors'

describe('getFieldErrorMessage', () => {
  it.each(Object.values(FieldErrorReason))(
    'should have copy for %s at every field',
    (reason) => {
      for (const field of [
        'displayName',
        'interests',
        'showsPresence',
      ] as const) {
        expect(getFieldErrorMessage(field, reason)).toMatch(/^[A-Z].+\.$/)
        expect(getFieldErrorMessage(field, reason)).not.toBe(
          'Check this field.'
        )
      }
    }
  )

  it.each(['SOMETHING_NEW', 'toString'])(
    'should have copy for the unknown reason %s',
    (reason) => {
      expect(getFieldErrorMessage('about', reason)).toBe('Check this field.')
    }
  )
})

describe('toFormErrors', () => {
  it('should put the errors in the order of the form', () => {
    expect(
      toFormErrors([
        { field: 'about', reason: 'TOO_LONG' },
        { field: 'displayName', reason: 'REQUIRED' },
      ])
    ).toEqual({
      formErrors: [
        { field: 'displayName', message: 'Enter your name.' },
        { field: 'about', message: 'Use up to 300 characters.' },
      ],
      hasOtherErrors: false,
    })
  })

  it('should tell when a field is not in the form', () => {
    expect(
      toFormErrors([{ field: 'avatarKey', reason: 'NOT_SUPPORTED' }])
    ).toEqual({ formErrors: [], hasOtherErrors: true })
  })
})
