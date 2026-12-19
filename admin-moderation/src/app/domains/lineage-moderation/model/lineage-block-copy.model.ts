import type { LineageVisibility } from './lineage-preview.model'
import type { BlockLineageErrorState } from './block-lineage.model'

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

/** Block dialog, its error states and the receipt (m10–m12, design README "Error codes and copy"). */
export const BLOCK_LINEAGE_COPY = {
  dialogTitle: 'Block this lineage?',
  impact: (total: number) =>
    `${tests(total)} will be blocked for everyone, including their authors. Learners lose access immediately. Authors see a blocked notice, not the content.`,
  reasonHint: 'Shown in the audit log. 8–500 characters.',
  acknowledge: (total: number) => `I understand this blocks ${tests(total)}`,
  cancel: 'Cancel',
  close: 'Close',
  confirm: 'Block lineage',
  submitting: 'Blocking…',
  retry: 'Retry',
  refreshPreview: 'Refresh preview',
  resolveCase: 'Resolve a case…',
  receiptPageTitle: 'Lineage blocked',
  receiptTitle: (affected: number) => `Lineage blocked · ${tests(affected)}`,
  caseId: 'Case ID',
  caseIdNote: 'Save this ID: it is the only way to resolve the case later.',
  affectedTests: 'Affected tests',
  rootLineage: 'Root lineage',
  scopeRevision: 'Scope revision',
  resolveLater: 'Resolve this case later…',
  backToTestReview: 'Back to test review',
  toastTitle: 'Lineage blocked',
  toastDetail: (affected: number) =>
    `${tests(affected)} ${affected === 1 ? 'is' : 'are'} no longer available to learners.`,
} as const

export type BlockLineageErrorCopy = { title: string; detail: string }

/** Alert inside the block dialog per failed state (m11). */
export const BLOCK_LINEAGE_ERROR_COPY = {
  network: {
    title: 'The request did not finish.',
    detail:
      'Check your connection and retry. Retrying is safe: the block will not be applied twice.',
  },
  changed: {
    title: 'The lineage changed. Refresh the preview and confirm again.',
    detail: 'Your reason is kept.',
  },
  'already-blocked': {
    title: 'Part of this lineage is already blocked. Continue in the existing moderation case.',
    detail: 'A new block is not possible until that case is resolved.',
  },
  'self-moderation': {
    title: 'Another staff member must handle this.',
    detail: 'This lineage contains a test you wrote, or a case you opened covers it.',
  },
  'role-required': {
    title: 'You no longer have permission to block lineages.',
    detail: 'Your moderation access changed. Ask a platform administrator.',
  },
  'not-found': LINEAGE_STATE_COPY.notFound,
} as const satisfies Record<BlockLineageErrorState, BlockLineageErrorCopy>
