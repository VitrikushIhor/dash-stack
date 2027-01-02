import { ApiError } from '@/shared/api'
import {
  ErrorCode,
  type RequestStatus,
  readProblem,
} from '@/shared/api/social-api'
import { type ChatRequest } from '@/entities/chat-request'

/** The request does not exist any more, for example because its sender deleted the profile. */
export const REQUEST_IS_GONE = 'GONE'

/** A request that I could not answer, because it was not open any more. */
export type ClosedRequest = {
  request: ChatRequest
  reason: RequestStatus | typeof REQUEST_IS_GONE
}

const GONE_CODES: ReadonlySet<string | null> = new Set([
  ErrorCode.NOT_FOUND,
  ErrorCode.NOT_ALLOWED,
])

/** Null when the request can still be open, so the same answer can be tried again. */
export function toClosedRequest(
  request: ChatRequest,
  error: unknown
): ClosedRequest | null {
  if (!(error instanceof ApiError)) return null
  if (error.code === ErrorCode.NO_LONGER_ACTIVE) {
    return { request, reason: readProblem(error).state ?? REQUEST_IS_GONE }
  }

  return GONE_CODES.has(error.code)
    ? { request, reason: REQUEST_IS_GONE }
    : null
}
