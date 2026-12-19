/**
 * The backend's `LEARNING_MODERATION_REVIEW.CONTENT_PURGE_CONFIRMATION`. Sent only after the Alert
 * Dialog is confirmed; the user types "DELETE", never this value (logic map §9). Copied, not
 * imported (TD-009).
 */
export const PURGE_CONFIRMATION = 'CONFIRM_LEARNING_CONTENT_PERMANENT_DELETION'

/** What the user types in "Type DELETE to confirm" (m15). Exact, case-sensitive. */
export const PURGE_TYPED_CONFIRMATION = 'DELETE'

/**
 * `/deletion?kind=test|topic&targetId=<id>`, the router contract of the review pages (AM3-F2).
 * Domains never import each other, so these two names are duplicated from
 * `content-review/model/review-actions.model.ts` (`PURGE_TARGET_QUERY_PARAMS`); keep them in sync.
 * The page reads them as component inputs (`withComponentInputBinding`).
 */
export const PURGE_TARGET_QUERY_PARAMS = { kind: 'kind', targetId: 'targetId' } as const

export const PURGE_KINDS = ['test', 'topic'] as const
export type PurgeKind = (typeof PURGE_KINDS)[number]

export const DEFAULT_PURGE_KIND: PurgeKind = 'test'

/** `LEARNING_CONTENT_PURGE_TARGET` of the backend: the `targetKind` argument and response field. */
export const PURGE_TARGET_KINDS = { test: 'TEST', topic: 'TOPIC' } as const satisfies Record<
  PurgeKind,
  string
>

/** `?kind=`: `test` or `topic`; anything else (or nothing) selects Test. */
export function parsePurgeKind(value: string | undefined): PurgeKind {
  return PURGE_KINDS.find((kind) => kind === value) ?? DEFAULT_PURGE_KIND
}

/** The response's `targetKind` (`TEST` / `TOPIC`) back to the toggle value, or `null` if unknown. */
export function purgeKindOf(targetKind: string): PurgeKind | null {
  return PURGE_KINDS.find((kind) => PURGE_TARGET_KINDS[kind] === targetKind) ?? null
}

/**
 * What one delete attempt submits. The idempotency key belongs to this snapshot: Retry with the
 * same values reuses it, a changed kind, ID or reason gets a new one (ARCHITECTURE.md §5.4). The
 * typed "DELETE" is not part of it: it only unlocks the button.
 */
export type PurgeValues = {
  kind: PurgeKind
  /** Trimmed, 1–128 characters. */
  targetId: string
  /** Trimmed, 8–500 characters. */
  reason: string
}

/** `PurgedLearningContent` (logic map §8.2). `purgedAt` stays an ISO string from the API. */
export type PurgeReceipt = {
  targetKind: string
  targetId: string
  purgedAt: string
  purgedTestCount: number
  deletedAttemptCount: number
}

/**
 * Dialog states after a failed deletion (m16):
 * - `network`: no answer; Retry sends the same key;
 * - `self-owned`: a per-screen state, never access loss;
 * - `role-required`: the interceptor also reports it to the access port;
 * - the rest: nothing to submit for this target now, only Close.
 */
export type PurgeErrorState =
  | 'network'
  | 'under-moderation'
  | 'retained-as-evidence'
  | 'pinned-in-topic'
  | 'self-owned'
  | 'role-required'
  | 'not-found'

/** "15 Dec 2026, 11:05" (m16 "Deleted at"), `en-GB` in the browser's time zone. */
export function formatPurgedAt(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(new Date(iso))
}
