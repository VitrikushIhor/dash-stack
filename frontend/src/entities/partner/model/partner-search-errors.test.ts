import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/api'
import {
  getLimitedWaitSeconds,
  isCursorRejected,
  isSearchLimited,
} from './partner-search-errors'

const limited = (retryAfterSeconds: number | null) =>
  new ApiError(
    429,
    'Failed',
    {
      statusCode: 429,
      message: 'Failed',
      error: 'Failed',
      code: 'RATE_LIMITED',
    },
    retryAfterSeconds
  )

const invalid = (field: string, reason: string) =>
  new ApiError(400, 'Failed', {
    statusCode: 400,
    message: 'Failed',
    error: 'Failed',
    code: 'VALIDATION_FAILED',
    errors: [{ field, reason }],
  })

describe('getLimitedWaitSeconds', () => {
  it.each([
    ['the time of the service', 20, 0, 20],
    ['at least one second', 0, 0, 1],
    ['longer after each limited try in a row', 0, 4, 16],
    ['never more than a minute by itself', 1, 20, 60],
    ['a minute without the header', null, 0, 60],
    ['an hour at most', 10_000_000, 0, 3600],
  ])('should wait %s', (_name, asked, failedRetries, seconds) => {
    expect(getLimitedWaitSeconds(failedRetries, limited(asked))).toBe(seconds)
  })
})

describe('isSearchLimited', () => {
  it('should tell the limit from other errors', () => {
    expect(isSearchLimited(limited(20))).toBe(true)
    expect(isSearchLimited(invalid('cursor', 'NOT_SUPPORTED'))).toBe(false)
    expect(isSearchLimited(new TypeError('Failed to fetch'))).toBe(false)
  })
})

describe('isCursorRejected', () => {
  it('should tell a rejected cursor from a wrong filter', () => {
    expect(isCursorRejected(invalid('cursor', 'NOT_SUPPORTED'))).toBe(true)
    expect(isCursorRejected(invalid('level', 'NOT_SUPPORTED'))).toBe(false)
    expect(isCursorRejected(limited(20))).toBe(false)
  })
})
