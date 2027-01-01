import { ApiError } from '@/shared/api'
import { FieldErrorReason } from '@/shared/api/social-api'

const RATE_LIMITED_CODE = 'RATE_LIMITED'
const CURSOR_FIELD = 'cursor'

const MIN_WAIT_SECONDS = 1
/** The limit counts one minute, so this is enough when the service does not name a time. */
const DEFAULT_WAIT_SECONDS = 60
/** A browser timer overflows after 24 days and would fire at once. */
const MAX_WAIT_SECONDS = 60 * 60
const MAX_BACKOFF_SECONDS = 60

export function isSearchLimited(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === RATE_LIMITED_CODE
}

/**
 * Seconds before the next try, at least as many as the service asks for. Each limited try in a row
 * doubles the shortest wait, so a header of 0 or 1 cannot start a tight loop.
 */
export function getLimitedWaitSeconds(
  failedRetries: number,
  error: ApiError
): number {
  const backoff = Math.min(
    MIN_WAIT_SECONDS * 2 ** failedRetries,
    MAX_BACKOFF_SECONDS
  )
  const asked = error.retryAfterSeconds ?? DEFAULT_WAIT_SECONDS

  return Math.min(Math.max(asked, backoff), MAX_WAIT_SECONDS)
}

/** The service does not accept this cursor any more, so the search starts from the first page. */
export function isCursorRejected(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.fieldErrors.some(
      ({ field, reason }) =>
        field === CURSOR_FIELD && reason === FieldErrorReason.NOT_SUPPORTED
    )
  )
}
