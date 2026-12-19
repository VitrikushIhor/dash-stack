export const LINEAGE_PREVIEW_PAGE_SIZE = 20
/** The backend's `MAX_LINEAGE_PREVIEW_PAGE_SIZE`; `first` never exceeds it. */
export const LINEAGE_PREVIEW_MAX_PAGE_SIZE = 50

export type LineageVisibility = 'PUBLIC' | 'UNLISTED' | 'PRIVATE'

/** One test of the lineage that the staff member is allowed to see (logic map §6). */
export type LineageEntry = {
  testId: string
  title: string
  /** `null` when the backend has no author for the test; the UI shows IDs only (§11 G5). */
  authorUserId: string | null
  visibility: LineageVisibility
  isRestricted: boolean
}

/** Aggregates of the first page: they describe the whole lineage, not the loaded rows. */
export type LineageSummary = {
  totalTestCount: number
  blockedTestCount: number
  rootLineageId: string
  /** Topology revision of the first page; AM4-F2 sends it as `expectedScopeRevision`. */
  scopeRevision: number
}

/** What one preview request reads: the route's test ID and the submitted reason, nothing else. */
export type LineagePreviewRequest = { testId: string; reason: string | null }

/**
 * `K` of "M shown · K hidden": tests the staff member cannot see. Only known once every page is
 * loaded; before that the summary says "more on next pages" (logic map §6).
 */
export function hiddenTestCount(
  totalTestCount: number,
  shownCount: number,
  hasNextPage: boolean
): number | null {
  if (hasNextPage) return null
  return Math.max(totalTestCount - shownCount, 0)
}

/**
 * - `reason-required`: private anchor opened by an administrator without a valid reason.
 * - `closed`: the session ended; the shell sends the user to sign-in.
 */
export type LineageViewState =
  | 'loading'
  | 'ready'
  | 'reason-required'
  | 'senior-required'
  | 'self-moderation'
  | 'not-found'
  | 'closed'
  | 'network-error'
