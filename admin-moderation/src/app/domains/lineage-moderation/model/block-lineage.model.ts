/**
 * The backend's `LEARNING_MODERATION_REVIEW.LINEAGE_BLOCK_CONFIRMATION`. Sent only after the Alert
 * Dialog is confirmed; never typed by the user (logic map §9). Copied, not imported (TD-009).
 */
export const LINEAGE_BLOCK_CONFIRMATION = 'CONFIRM_LEARNING_LINEAGE_BLOCK'

/**
 * What one block attempt submits. The idempotency key belongs to this snapshot: Retry with the same
 * values reuses it, a changed reason or a refreshed revision gets a new one (ARCHITECTURE.md §5.4).
 */
export type BlockLineageValues = {
  testId: string
  expectedScopeRevision: number
  /** Trimmed, 8–500 characters. */
  reason: string
}

/** `BlockedLearningTestLineage`: the case ID is the only way to resolve the case later (§11 G2). */
export type BlockLineageReceipt = {
  caseId: string
  affectedTestCount: number
  rootLineageId: string
  scopeRevision: number
}

/**
 * Dialog states after a failed block (m11):
 * - `network`: no answer; Retry sends the same key;
 * - `changed`: scope or membership changed; "Refresh preview", the reason is kept;
 * - `already-blocked`, `role-required`, `not-found`: nothing left to submit, only Close;
 * - `self-moderation`: a per-screen state, never access loss.
 */
export type BlockLineageErrorState =
  'network' | 'changed' | 'already-blocked' | 'self-moderation' | 'role-required' | 'not-found'

/** Query parameter of `/cases/resolve` that pre-fills the Case ID (AM5-F1). */
export const RESOLVE_CASE_ID_PARAM = 'caseId'
