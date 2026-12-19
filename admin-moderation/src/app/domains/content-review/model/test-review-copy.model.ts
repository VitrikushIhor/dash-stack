/** Copy of the test review (m04, m05, design README "Error codes and copy"). */
export const TEST_REVIEW_COPY = {
  eyebrow: 'Test review · read only',
  pageTitle: 'Test review',
  testIdLabel: 'Test ID',
  version: (versionNumber: number) => `Version ${versionNumber}`,
  restricted: 'Restricted',
  auditTitle: 'Your review is recorded in the audit log.',
  auditDetail: 'Only the published version is shown. Drafts are not available to moderation.',
  reviewedWithReasonTitle: 'Private content · reviewed with reason',
  reviewedWithReasonDetail: (reason: string) =>
    `“${reason}” Your review is recorded in the audit log.`,
  previewLineage: 'Preview lineage block',
  permanentlyDelete: 'Permanently delete',
  contentLabel: 'Published content',
  description: 'Description',
  questions: 'Questions',
  questionSummary: (questions: number, groups: number) =>
    `${questions} in ${groups} ${groups === 1 ? 'group' : 'groups'}`,
  groupTitle: (number: number, title: string) =>
    title.trim().length === 0 ? `Part ${number}` : `Part ${number} · ${title}`,
  question: (number: number) => `Question ${number}`,
  correct: 'Correct',
  explanation: 'Explanation',
  acceptedAnswers: 'Accepted answers',
  noAcceptedAnswers: 'None',
  gapAnswersCaption: 'Gap answers',
  gapColumn: 'Gap',
  modeColumn: 'Mode',
  gapAnswersColumn: 'Accepted answers / options',
  correctOptionSuffix: ' · correct',
  matchingDefaultPrompt: 'Match the pairs',
  backToFindContent: 'Back to Find content',
  retry: 'Retry',
  reasonTitle: 'Private content needs a reason',
  reasonDetail: 'Reviewing private content is recorded with your reason in the audit log.',
  reviewWithReason: 'Review with reason',
  loadingImage: 'Loading image…',
  imageUnavailable: 'Image unavailable',
} as const

export type ReviewStateCopy = { title: string; detail?: string }

/** Full-card states of a review (m05, m20). */
export const REVIEW_STATE_COPY = {
  private: {
    title: 'Only platform administrators can review private content.',
    detail: 'This test is private. Ask a platform administrator if it needs a review.',
  },
  notFound: {
    title: 'Not found or not reviewable',
    detail: 'Check the link or ID. Only published tests and topics can be reviewed.',
  },
  selfModeration: {
    title: 'You can’t review this content',
    detail: 'Another staff member must handle this.',
  },
  networkError: {
    title: 'Couldn’t reach the server',
    detail: 'Retrying is safe: nothing is applied twice.',
  },
  invalidContent: {
    title: 'This test can’t be shown',
    detail: 'Its published content has a format the console doesn’t recognise.',
  },
} as const satisfies Record<string, ReviewStateCopy>
