import { describe, expect, it } from 'vitest'
import { ApiError } from '../http/api-error'
import { isCursorRejected, readProblem } from './problem'

const failure = (extra: object) =>
  new ApiError(400, 'Failed', {
    statusCode: 400,
    message: 'Failed',
    error: 'Failed',
    ...extra,
  })

describe('readProblem', () => {
  it('should read what the service adds to an error', () => {
    const problem = {
      box: 'INCOMING',
      state: 'EXPIRED',
      nextAttemptAt: '2027-01-02T09:39:12.345+00:00',
    }

    expect(readProblem(failure(problem))).toEqual(problem)
  })

  it('should ignore values that this version does not know', () => {
    expect(
      readProblem(failure({ box: 'SIDEWAYS', state: 7, nextAttemptAt: 'soon' }))
    ).toEqual({ box: null, state: null, nextAttemptAt: null })
  })

  it('should read nothing from an error without a body', () => {
    expect(readProblem(new ApiError(502, 'Failed'))).toEqual({})
  })
})

describe('isCursorRejected', () => {
  const invalid = (field: string) =>
    failure({
      code: 'VALIDATION_FAILED',
      errors: [{ field, reason: 'NOT_SUPPORTED' }],
    })

  it('should tell a rejected cursor from a wrong filter', () => {
    expect(isCursorRejected(invalid('cursor'))).toBe(true)
    expect(isCursorRejected(invalid('level'))).toBe(false)
    expect(isCursorRejected(new TypeError('Failed to fetch'))).toBe(false)
  })
})
