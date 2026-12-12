import { LearningApiError } from '@/shared/api/learning-graphql'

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
      'Learning operation ticket is invalid or expired',
      'Learning test opening has expired',
      'Learning operation receipt has expired',
      'Learning test result has expired',
    ]
  )
}

export function isLearningTestCopySourceConflict(error: unknown): boolean {
  return (
    error instanceof LearningApiError &&
    error.code === 'CONFLICT' &&
    error.message === 'Selected test version changed; reload before copying'
  )
}

export function isLearningReceiptExpired(error: unknown): boolean {
  return hasLearningError(
    error,
    ['LEARNING_RECEIPT_EXPIRED', 'LEARNING_ATTEMPT_EXPIRED'],
    [
      'Learning operation receipt has expired',
      'Learning test result has expired',
    ]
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
    [
      'Learning operation ticket is invalid or expired',
      'Learning test opening has expired',
      'Learning operation receipt has expired',
    ]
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
