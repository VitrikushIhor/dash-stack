import type { LineageVisibility } from './lineage-preview.model'

function tests(count: number): string {
  return count === 1 ? '1 test' : `${count} tests`
}

/** Copy of the lineage block preview (m08, m09, design README "Error codes and copy"). */
export const LINEAGE_BLOCK_COPY = {
  eyebrow: 'Test lineage',
  title: 'Lineage block preview',
  description:
    'A lineage is this test and every independent copy made from it, including copies in topics and copies of copies. Blocking applies to the whole subtree.',
  lineageOf: 'Lineage of',
  root: 'root',
  willBeBlocked: (total: number) => `${tests(total)} will be blocked`,
  shownWithMore: (shown: number) => `${shown} shown · more on next pages`,
  shownWithHidden: (shown: number, hidden: number) =>
    `${shown} shown · ${hidden} hidden (no permission or not published)`,
  refresh: 'Refresh',
  tableCaption: 'Tests in this lineage',
  titleColumn: 'Title',
  testIdColumn: 'Test ID',
  authorIdColumn: 'Author ID',
  visibilityColumn: 'Visibility',
  statusColumn: 'Status',
  testIdLabel: 'Test ID',
  authorIdLabel: 'Author ID',
  noAuthor: '—',
  active: 'Active',
  restricted: 'Restricted',
  loadMore: 'Load more',
  backToTestReview: 'Back to test review',
  blockLineage: 'Block lineage…',
  emptyPageTitle: 'No tests you can see on this page',
  emptyPageDetail: 'Some tests are hidden from you. Load more to continue.',
  alreadyBlockedTitle:
    'Part of this lineage is already blocked. Continue in the existing moderation case.',
  alreadyBlockedDetail: (blocked: number) =>
    `${tests(blocked)} in this lineage ${blocked === 1 ? 'is' : 'are'} blocked by an open case. A new block is not possible until that case is resolved.`,
  resolveCase: 'Resolve a case…',
  lineageChangedTitle: 'The lineage changed while you were reviewing it. Refresh the preview.',
  lineageChangedDetail: 'Loaded pages came from different versions of the lineage.',
  previewWithReason: 'Preview with reason',
  retry: 'Retry',
} as const

export const LINEAGE_VISIBILITY_LABELS: Record<LineageVisibility, string> = {
  PUBLIC: 'Public',
  UNLISTED: 'Unlisted',
  PRIVATE: 'Private',
}

export type LineageStateCopy = { title: string; detail: string }

/** Full-card states of the preview (m09, m20). */
export const LINEAGE_STATE_COPY = {
  seniorRequired: {
    title: 'Senior moderators and administrators only',
    detail: 'Lineage previews and blocks need a senior moderation role.',
  },
  selfModeration: {
    title: 'Another staff member must handle this',
    detail: 'This lineage contains a test you wrote, or it is covered by a case you opened.',
  },
  notFound: {
    title: 'Not found or not reviewable',
    detail: 'Check the link or ID. Only published content can be reviewed.',
  },
  networkError: {
    title: 'Couldn’t reach the server',
    detail: 'Retrying is safe: nothing is applied twice.',
  },
} as const satisfies Record<string, LineageStateCopy>
