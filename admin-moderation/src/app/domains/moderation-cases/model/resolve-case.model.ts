/**
 * The backend's `LEARNING_MODERATION_REVIEW.CASE_RESOLUTION_CONFIRMATION`. Sent only after the Alert
 * Dialog is confirmed; never typed by the user (logic map §9). Copied, not imported (TD-009).
 */
export const CASE_RESOLUTION_CONFIRMATION = 'CONFIRM_LEARNING_MODERATION_CASE_RESOLUTION'

/** `LEARNING_MODERATION_CASE_STATE.CLOSED`, the only state a resolution returns. */
export const CLOSED_CASE_STATE = 'CLOSED'

/**
 * What one resolve attempt submits. The idempotency key belongs to this snapshot: Retry with the
 * same values reuses it, a changed case ID or reason gets a new one (ARCHITECTURE.md §5.4).
 */
export type ResolveCaseValues = {
  /** Trimmed, 1–128 characters. */
  caseId: string
  /** Trimmed, 8–500 characters. */
  reason: string
}

/** `ResolvedLearningModerationCase` (logic map §8.1). Dates stay ISO strings from the API. */
export type ResolveCaseReceipt = {
  caseId: string
  state: string
  closedAt: string
  evidenceExpiresAt: string
  liftedTestRestrictionCount: number
  liftedTopicRestrictionCount: number
}

/**
 * Dialog states after a failed resolution (m14):
 * - `network`: no answer; Retry sends the same key;
 * - `self-opened`, `self-owned`: per-screen states, never access loss;
 * - `role-required`: the interceptor also reports it to the access port;
 * - the rest: nothing left to submit for this case, only Close.
 */
export type ResolveCaseErrorState =
  | 'network'
  | 'not-found'
  | 'not-open'
  | 'self-opened'
  | 'self-owned'
  | 'role-required'
  | 'scope-unresolvable'

const DATE_TIME_LOCALE = 'en-GB'

/** "15 Dec 2026, 10:42" (m14 "Closed at"). */
export function formatCaseDateTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(DATE_TIME_LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(new Date(iso))
}

/** "14 Jan 2027" (m14 "Evidence kept until"). */
export function formatCaseDate(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(DATE_TIME_LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(new Date(iso))
}
