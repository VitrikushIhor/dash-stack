import { HttpErrorResponse } from '@angular/common/http'
import { ApiError } from './api-error'
import { ERROR_CODES } from './error-codes'

const NETWORK_MESSAGE = 'Couldn’t reach the server. Retrying is safe: nothing is applied twice.'

function readBodyField(body: unknown, field: 'code' | 'message'): string | undefined {
  if (typeof body !== 'object' || body === null) return undefined
  const value = (body as Record<string, unknown>)[field]
  return typeof value === 'string' ? value : undefined
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return new ApiError(NETWORK_MESSAGE, { code: ERROR_CODES.NETWORK_ERROR, status: 0 })
    }
    const code =
      readBodyField(error.error, 'code') ??
      (error.status === 401 ? ERROR_CODES.UNAUTHORIZED : undefined)
    return new ApiError(readBodyField(error.error, 'message') ?? error.message, {
      code,
      status: error.status,
    })
  }
  return new ApiError(error instanceof Error ? error.message : 'Unexpected error.')
}

export function createTimeoutError(): ApiError {
  return new ApiError(NETWORK_MESSAGE, { code: ERROR_CODES.TIMEOUT })
}

const SERVER_ERROR_STATUS = 500

/** A failure that says nothing about the session: no connection, a timeout or a server error. */
export function isTransientFailure(error: ApiError): boolean {
  return (
    error.code === ERROR_CODES.NETWORK_ERROR ||
    error.code === ERROR_CODES.TIMEOUT ||
    (error.status ?? 0) >= SERVER_ERROR_STATUS
  )
}
