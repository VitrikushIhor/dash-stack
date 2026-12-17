import { LearningApiError } from '../api/graphql'

const MESSAGE = {
  TICKET_INVALID: 'Learning operation ticket is invalid or expired',
  OPENING_EXPIRED: 'Learning test opening has expired',
  RECEIPT_EXPIRED: 'Learning operation receipt has expired',
  RESULT_EXPIRED: 'Learning test result has expired',
  COPY_SOURCE_CHANGED: 'Selected test version changed; reload before copying',
} as const

export function learningErrorMessage(
  error: unknown,
  fallback = 'Learning operation failed.'
): string {
  return error instanceof Error ? error.message : fallback
}

export function isLearningAccessDenied(error: unknown): boolean {
  return (
    error instanceof LearningApiError &&
    ['FORBIDDEN', 'NOT_FOUND'].includes(error.code ?? '')
  )
}

export function isLearningOperationTerminal(error: unknown): boolean {
  return hasLearningError(
    error,
    [
      'INVALID_OPERATION_TICKET',
      'LEARNING_OPENING_EXPIRED',
      'LEARNING_RECEIPT_EXPIRED',
      'LEARNING_ATTEMPT_EXPIRED',
    ],
    [
      MESSAGE.TICKET_INVALID,
      MESSAGE.OPENING_EXPIRED,
      MESSAGE.RECEIPT_EXPIRED,
      MESSAGE.RESULT_EXPIRED,
    ]
  )
}

export function isLearningTestCopySourceConflict(error: unknown): boolean {
  return (
    error instanceof LearningApiError &&
    error.code === 'CONFLICT' &&
    error.message === MESSAGE.COPY_SOURCE_CHANGED
  )
}

export function isLearningReceiptExpired(error: unknown): boolean {
  return hasLearningError(
    error,
    ['LEARNING_RECEIPT_EXPIRED', 'LEARNING_ATTEMPT_EXPIRED'],
    [MESSAGE.RECEIPT_EXPIRED, MESSAGE.RESULT_EXPIRED]
  )
}

export function isLearningOpeningExpired(error: unknown): boolean {
  return hasLearningError(
    error,
    ['LEARNING_OPENING_EXPIRED'],
    [MESSAGE.OPENING_EXPIRED]
  )
}

export function isLearningOpeningTicketExpired(error: unknown): boolean {
  return hasLearningError(
    error,
    [
      'INVALID_OPERATION_TICKET',
      'LEARNING_OPENING_EXPIRED',
      'LEARNING_RECEIPT_EXPIRED',
    ],
    [MESSAGE.TICKET_INVALID, MESSAGE.OPENING_EXPIRED, MESSAGE.RECEIPT_EXPIRED]
  )
}

function hasLearningError(
  error: unknown,
  codes: readonly string[],
  messages: readonly string[]
): boolean {
  return (
    error instanceof Error &&
    (messages.includes(error.message) ||
      (error instanceof LearningApiError && codes.includes(error.code ?? '')))
  )
}

export function isDefinitiveLearningFailure(
  error: unknown
): error is LearningApiError {
  return (
    error instanceof LearningApiError &&
    [
      'BAD_REQUEST',
      'CONFLICT',
      'FORBIDDEN',
      'NOT_FOUND',
      'UNAUTHORIZED',
    ].includes(error.code ?? '')
  )
}
