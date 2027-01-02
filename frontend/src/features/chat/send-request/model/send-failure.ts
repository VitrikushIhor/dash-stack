import { ApiError } from '@/shared/api'
import { ErrorCode, RequestBox, readProblem } from '@/shared/api/social-api'
import { type PartnerContact } from '@/entities/partner'

export const SEND_FAILURE = {
  /** The same call works again within a minute, or the connection is bad: the form stays. */
  TRY_LATER: 'TRY_LATER',
  UNKNOWN: 'UNKNOWN',
  /** Nothing to try again now: the message takes the place of the form. */
  DAILY_LIMIT: 'DAILY_LIMIT',
  THEY_ASKED: 'THEY_ASKED',
  I_ASKED: 'I_ASKED',
  CHAT_OPEN: 'CHAT_OPEN',
  NOT_ALLOWED: 'NOT_ALLOWED',
  NOT_AVAILABLE: 'NOT_AVAILABLE',
  PROFILE_REQUIRED: 'PROFILE_REQUIRED',
} as const

export type FormFailure =
  | { kind: typeof SEND_FAILURE.TRY_LATER; seconds: number }
  | { kind: typeof SEND_FAILURE.UNKNOWN }

export type FinalFailure =
  | { kind: typeof SEND_FAILURE.DAILY_LIMIT; nextAttemptAt: string }
  | { kind: typeof SEND_FAILURE.THEY_ASKED }
  | { kind: typeof SEND_FAILURE.I_ASKED }
  | { kind: typeof SEND_FAILURE.CHAT_OPEN; conversationId: string }
  | { kind: typeof SEND_FAILURE.NOT_ALLOWED; nextRequestAt: string | null }
  | { kind: typeof SEND_FAILURE.NOT_AVAILABLE }
  | { kind: typeof SEND_FAILURE.PROFILE_REQUIRED }

export type SendFailure = FormFailure | FinalFailure

/** The limit of tries counts one minute, so a longer wait is the limit of requests in a day. */
const LIMIT_OF_TRIES_SECONDS = 60

/** These answers mean that the page shows an old state of this person. */
const OLD_STATE_CODES: ReadonlySet<string | null> = new Set([
  ErrorCode.ALREADY_PENDING,
  ErrorCode.NOT_ALLOWED,
])

export function isContactOutdated(error: unknown): boolean {
  return error instanceof ApiError && OLD_STATE_CODES.has(error.code)
}

export function isFormFailure(failure: SendFailure): failure is FormFailure {
  return (
    failure.kind === SEND_FAILURE.TRY_LATER ||
    failure.kind === SEND_FAILURE.UNKNOWN
  )
}

function toLimitFailure(error: ApiError): SendFailure {
  const seconds = error.retryAfterSeconds ?? LIMIT_OF_TRIES_SECONDS
  const { nextAttemptAt } = readProblem(error)

  return nextAttemptAt && seconds > LIMIT_OF_TRIES_SECONDS
    ? { kind: SEND_FAILURE.DAILY_LIMIT, nextAttemptAt }
    : { kind: SEND_FAILURE.TRY_LATER, seconds: Math.max(seconds, 1) }
}

function toPendingFailure(box: RequestBox | null | undefined): SendFailure {
  return {
    kind:
      box === RequestBox.INCOMING
        ? SEND_FAILURE.THEY_ASKED
        : SEND_FAILURE.I_ASKED,
  }
}

/** `NOT_ALLOWED` has several reasons; the partner, read again, says which one it is. */
function toNotAllowedFailure(contact: PartnerContact | null): SendFailure {
  if (contact?.conversationId) {
    return {
      kind: SEND_FAILURE.CHAT_OPEN,
      conversationId: contact.conversationId,
    }
  }
  if (contact?.request) return toPendingFailure(contact.request.box)

  return {
    kind: SEND_FAILURE.NOT_ALLOWED,
    nextRequestAt: contact?.nextRequestAt ?? null,
  }
}

export function toSendFailure(
  error: unknown,
  contact: PartnerContact | null
): SendFailure {
  if (!(error instanceof ApiError)) return { kind: SEND_FAILURE.UNKNOWN }

  switch (error.code) {
    case ErrorCode.RATE_LIMITED:
      return toLimitFailure(error)
    case ErrorCode.ALREADY_PENDING:
      return toPendingFailure(readProblem(error).box)
    case ErrorCode.NOT_ALLOWED:
      return toNotAllowedFailure(contact)
    case ErrorCode.NOT_FOUND:
      return { kind: SEND_FAILURE.NOT_AVAILABLE }
    case ErrorCode.PROFILE_REQUIRED:
      return { kind: SEND_FAILURE.PROFILE_REQUIRED }
    default:
      return { kind: SEND_FAILURE.UNKNOWN }
  }
}
