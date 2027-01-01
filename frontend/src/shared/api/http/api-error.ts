import type { ApiErrorResponse, ApiFieldError } from '../types'

function isFieldError(value: unknown): value is ApiFieldError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'field' in value &&
    typeof value.field === 'string' &&
    'reason' in value &&
    typeof value.reason === 'string'
  )
}

export class ApiError extends Error {
  readonly statusCode: number
  readonly errorCode: string
  readonly details: ApiErrorResponse | null
  readonly validationMessages: string[]
  /** Machine-readable code of social-chat and the proxies, such as `PROFILE_REQUIRED` */
  readonly code: string | null
  /** Wrong fields that social-chat names; empty for every other error */
  readonly fieldErrors: ApiFieldError[]
  /** Seconds from the `Retry-After` header; null without one */
  readonly retryAfterSeconds: number | null

  constructor(
    statusCode: number,
    message: string,
    raw: ApiErrorResponse | null = null,
    retryAfterSeconds: number | null = null
  ) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.errorCode = raw?.error ?? 'UnknownError'
    this.details = raw
    this.validationMessages = Array.isArray(raw?.message) ? raw!.message : []
    this.code = typeof raw?.code === 'string' ? raw.code : null
    this.fieldErrors = Array.isArray(raw?.errors)
      ? raw.errors.filter(isFieldError)
      : []
    this.retryAfterSeconds = retryAfterSeconds
  }

  get isValidationError(): boolean {
    return this.statusCode === 400 && this.validationMessages.length > 0
  }

  get isUnauthorized(): boolean {
    return this.statusCode === 401
  }

  get isForbidden(): boolean {
    return this.statusCode === 403
  }

  get isNotFound(): boolean {
    return this.statusCode === 404
  }
}

/**
 * Extracts a single readable message from a NestJS-style error payload.
 * message can be a string OR an array of validation strings.
 */
export function extractErrorMessage(
  payload: unknown,
  fallback = 'An error occurred'
): string {
  if (!payload || typeof payload !== 'object') return fallback
  const data = payload as Partial<ApiErrorResponse>

  if (Array.isArray(data.message)) return data.message[0] ?? fallback
  if (typeof data.message === 'string') return data.message

  return fallback
}
