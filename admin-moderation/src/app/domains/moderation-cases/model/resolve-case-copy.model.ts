import { CLOSED_CASE_STATE, type ResolveCaseErrorState } from './resolve-case.model'

/** Resolve case form, dialog and receipt (m13, m14, logic map §8.1). */
export const RESOLVE_CASE_COPY = {
  eyebrow: 'Cases',
  title: 'Resolve case',
  description:
    'Resolving a case lifts all of its restrictions. Content blocked by other cases stays blocked. An evidence copy is kept for 30 days.',
  caseIdLabel: 'Case ID',
  caseIdHint: 'From a lineage block receipt or the audit log. Cases can’t be listed or searched.',
  reasonHint: 'Shown in the audit log. 8–500 characters.',
  submit: 'Resolve case…',
  dialogTitle: 'Resolve this case?',
  dialogDescription:
    'All restrictions from this case will be lifted. Content blocked by other cases stays blocked.',
  dialogCase: 'Case',
  cancel: 'Cancel',
  close: 'Close',
  confirm: 'Resolve case',
  submitting: 'Resolving…',
  retry: 'Retry',
  receiptTitle: (tests: number, topics: number) =>
    `Case closed · ${tests} test and ${topics} topic restrictions lifted`,
  caseId: 'Case ID',
  state: 'State',
  closedAt: 'Closed at',
  evidenceKeptUntil: 'Evidence kept until',
  lifted: 'Lifted',
  liftedCounts: (tests: number, topics: number) => `${tests} test · ${topics} topic restrictions`,
} as const

/** Labels of `ResolvedLearningModerationCase.state`; an unknown state is shown as sent. */
export const CASE_STATE_LABELS: Readonly<Record<string, string>> = {
  [CLOSED_CASE_STATE]: 'Closed',
}

export type ResolveCaseErrorCopy = { title: string; detail?: string }

/** Alert inside the resolve dialog per failed state (m14, design README "Error codes and copy"). */
export const RESOLVE_CASE_ERROR_COPY = {
  network: {
    title: 'Couldn’t reach the server',
    detail: 'Retrying is safe: nothing is applied twice.',
  },
  'not-found': {
    title: 'No case with this ID.',
    detail: 'Check the ID in the block receipt or the audit log.',
  },
  'not-open': {
    title: 'This case is already closed.',
    detail: 'Its restrictions were lifted earlier.',
  },
  'self-opened': { title: 'You opened this case. Another staff member must resolve it.' },
  'self-owned': {
    title: 'This case covers content you wrote. Another staff member must resolve it.',
  },
  'role-required': {
    title: 'Senior moderators and administrators only.',
    detail: 'Your role can’t resolve cases.',
  },
  'scope-unresolvable': {
    title: 'This case can’t be resolved right now.',
    detail: 'Its blocked content changed. Try again later or ask a platform administrator.',
  },
} as const satisfies Record<ResolveCaseErrorState, ResolveCaseErrorCopy>
