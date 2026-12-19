import type { PurgeErrorState, PurgeKind } from './purge-content.model'

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

/** Permanent deletion page, dialog and receipt (m15, m16, logic map §8.2). */
export const PURGE_COPY = {
  eyebrow: 'Cases',
  title: 'Permanent deletion',
  description:
    'Platform administrators only. Content under an open case or still kept as evidence can’t be deleted.',
  dangerZone: 'Danger zone',
  dangerText: (kind: PurgeKind) =>
    `This permanently deletes the ${kind} and all learner attempts. This cannot be undone.`,
  targetLabel: 'Target',
  targetIdLabel: 'Target ID',
  targetIdPlaceholder: 'Paste a test or topic ID',
  targetIdHint: 'Or start from “Permanently delete” on a review page.',
  reasonHint: 'Shown in the audit log. 8–500 characters.',
  typedConfirmationLabel: 'Type DELETE to confirm',
  submit: 'Delete permanently',
  dialogTitle: (kind: PurgeKind) => `Permanently delete this ${kind}?`,
  cancel: 'Cancel',
  close: 'Close',
  confirm: 'Delete permanently',
  submitting: 'Deleting…',
  retry: 'Retry',
  resolveCase: 'Resolve case…',
  receiptTitle: (tests: number, attempts: number) =>
    `Deleted ${plural(tests, 'test', 'tests')} and ${plural(attempts, 'attempt', 'attempts')}`,
  target: 'Target',
  deletedAt: 'Deleted at',
  testsDeleted: 'Tests deleted',
  topicExercises: (count: number) => `${count} (topic exercises)`,
  attemptsDeleted: 'Attempts deleted',
} as const

export const PURGE_KIND_LABELS = {
  test: 'Test',
  topic: 'Topic',
} as const satisfies Record<PurgeKind, string>

export type PurgeErrorCopy = { title: string; detail?: string }

/** Alert inside the delete dialog per failed state (m16, design README "Error codes and copy"). */
export const PURGE_ERROR_COPY = {
  network: {
    title: 'Couldn’t reach the server',
    detail: 'Retrying is safe: nothing is applied twice.',
  },
  'under-moderation': {
    title: 'This content is under moderation.',
    detail: 'An open case or an active block covers it. Resolve the case first.',
  },
  'retained-as-evidence': {
    title: 'This content is kept as evidence.',
    detail: 'A case closed less than 30 days ago. Try again after the evidence period ends.',
  },
  'pinned-in-topic': {
    title: 'This test is part of a published topic.',
    detail:
      'It is an exercise in the current version of a live topic. Delete the topic or wait until the topic no longer uses it.',
  },
  'self-owned': { title: 'You wrote this content. Another administrator must delete it.' },
  'role-required': { title: 'Platform administrators only.' },
  'not-found': { title: 'No test or topic with this ID.' },
} as const satisfies Record<PurgeErrorState, PurgeErrorCopy>
