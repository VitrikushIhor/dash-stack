/** Audit log page (m19, m20, logic map §10.4). */
export const AUDIT_LOG_COPY = {
  eyebrow: 'Administration',
  title: 'Audit log',
  description: 'Newest first. Entries are kept for one year. There is no search or filter yet.',
  /** Under the description while the table is wider than its card (m22, 768 px). */
  scrollHint: 'Scroll the table sideways to see every column.',
  tableCaption: 'Audit events',
  whenColumn: 'When',
  actionColumn: 'Action',
  actorColumn: 'Actor',
  targetColumn: 'Target',
  reasonColumn: 'Reason',
  keptUntilColumn: 'Kept until',
  user: 'User',
  resolveCase: 'Resolve case…',
  resolveCaseFor: (caseId: string) => `Resolve case… ${caseId}`,
  loadMore: 'Load more',
  retry: 'Retry',
  empty: 'No audit events yet.',
} as const

/** Full-card states of the audit log (m20). */
export const AUDIT_STATE_COPY = {
  networkError: {
    title: 'Couldn’t reach the server',
    detail: 'Retrying is safe: nothing is applied twice.',
  },
  adminRequired: { title: 'Platform administrators only.' },
} as const
