import type { RoleErrorState, RoleReceiptKind } from './platform-role.model'

const SHORT_ID_LENGTH = 8

/** "e4b19c2d…": the first 8 characters, as the dialogs show user IDs (m18). */
export function shortUserId(userId: string): string {
  return userId.length > SHORT_ID_LENGTH ? `${userId.slice(0, SHORT_ID_LENGTH)}…` : userId
}

/** Platform roles page, dialogs and receipts (m17, m18, logic map §10.1–10.3). */
export const PLATFORM_ROLES_COPY = {
  eyebrow: 'Administration',
  title: 'Platform roles',
  description:
    'Platform roles are separate from organization roles. An account has at most one. Names and emails aren’t available: use the exact user ID.',
  assignRole: 'Assign role…',
  tableCaption: 'Platform role assignments',
  userIdColumn: 'User ID',
  roleColumn: 'Role',
  actionsColumn: 'Actions',
  userIdLabel: 'User ID',
  you: 'You',
  changeRole: 'Change role…',
  revoke: 'Revoke…',
  changeRoleFor: (userId: string) => `Change role… ${userId}`,
  revokeFor: (userId: string) => `Revoke… ${userId}`,
  loadMore: 'Load more',
  retry: 'Retry',
  reload: 'Reload',
  cancel: 'Cancel',
  close: 'Close',
  assignTitle: 'Assign role',
  changeTitle: 'Change role',
  revokeTitle: 'Revoke role',
  userIdHint: 'The ID of an existing account, up to 128 characters.',
  roleLabel: 'Role',
  reasonHint: 'Shown in the audit log. 8–500 characters.',
  adminWarning: 'Administrators can manage roles and permanently delete content.',
  /** "Give **{role}** to `{userId}`?" — the parts around the bold role and the ID (§10.2). */
  give: 'Give',
  to: 'to',
  /** "Change `{userId}` from **{old}** to **{new}**?" (§10.2). */
  change: 'Change',
  from: 'from',
  /** "Remove **{role}** from `{userId}`? They keep their normal account." (§10.3). */
  remove: 'Remove',
  youSuffix: '(you)',
  keepAccount: 'They keep their normal account.',
  revokeSelfTitle: 'You will lose access to this console immediately.',
  revokeSelfDetail: 'This is your own role. Another administrator will have to give it back.',
  confirmAssign: 'Assign role',
  confirmChange: 'Change role',
  confirmRevoke: 'Revoke role',
  confirmRevokeSelf: 'Revoke my role',
  submittingAssign: 'Assigning…',
  submittingChange: 'Changing…',
  submittingRevoke: 'Revoking…',
  receiptRole: 'Role',
  receiptRevision: 'Revision',
} as const

/** Receipt titles (m18). `changed` and `revoked` are not drawn; they follow "Role assigned". */
export const ROLE_RECEIPT_TITLES = {
  assigned: 'Role assigned',
  changed: 'Role changed',
  unchanged: 'No change: the user already has this role.',
  revoked: 'Role revoked',
} as const satisfies Record<RoleReceiptKind, string>

export type RoleErrorCopy = { title: string; detail?: string }

/** Alert inside a role dialog per failed state (m18, design README "Error codes and copy"). */
export const ROLE_ERROR_COPY = {
  network: {
    title: 'Couldn’t reach the server',
    detail: 'Retrying is safe: nothing is applied twice.',
  },
  'revision-conflict': { title: 'This assignment changed. Reload the list and try again.' },
  'last-admin': {
    title: 'The last platform administrator can’t be removed.',
    detail: 'Assign another administrator first.',
  },
  'target-not-found': { title: 'No account with this ID.', detail: 'Check the exact user ID.' },
  'not-allowed': { title: 'This role change isn’t allowed.' },
  'admin-required': {
    title: 'This role change isn’t allowed.',
    detail: 'Platform administrators only.',
  },
} as const satisfies Record<RoleErrorState, RoleErrorCopy>

/** Full-card states of the roles list (m20). */
export const ROLES_STATE_COPY = {
  networkError: {
    title: 'Couldn’t reach the server',
    detail: 'Retrying is safe: nothing is applied twice.',
  },
  adminRequired: { title: 'Platform administrators only.' },
} as const
