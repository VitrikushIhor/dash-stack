import { ENTITY_ID_MAX_LENGTH, reasonRules } from '../../../shared/util'

/**
 * `LearningPlatformRole` in the select's order (m18: Platform administrator, Senior moderator,
 * Moderator). Domains never import the shell, so the shell's role list is duplicated here.
 */
export const PLATFORM_ROLES = ['PLATFORM_ADMIN', 'SENIOR_MODERATOR', 'MODERATOR'] as const

export type PlatformRole = (typeof PLATFORM_ROLES)[number]

/** A new assignment starts as the least privileged role, so a slip never grants administration. */
export const DEFAULT_ASSIGN_ROLE: PlatformRole = 'MODERATOR'

/** Role badges (design README "Shell and navigation", m17). */
export const PLATFORM_ROLE_LABELS = {
  PLATFORM_ADMIN: 'Platform administrator',
  SENIOR_MODERATOR: 'Senior moderator',
  MODERATOR: 'Moderator',
} as const satisfies Record<PlatformRole, string>

export function isPlatformRole(value: unknown): value is PlatformRole {
  return PLATFORM_ROLES.some((role) => role === value)
}

/**
 * The backend's `LEARNING_PLATFORM_ROLE_CHANGE.CONFIRMATION`, sent by change and revoke after the
 * dialog is confirmed; never typed by the user (logic map §9). Copied, not imported (TD-009).
 */
export const ROLE_CHANGE_CONFIRMATION = 'CONFIRM_PLATFORM_ROLE_CHANGE'

/** Logic map §10.1: `first` is 50 by default and at most 100. */
export const ROLE_PAGE_SIZE = 50
export const ROLE_MAX_PAGE_SIZE = 100

export const ROLE_USER_ID_MAX_LENGTH = ENTITY_ID_MAX_LENGTH

/** One row of `learningPlatformRoleAssignments`. `revision` is kept for the actions, never shown. */
export type RoleAssignment = {
  userId: string
  role: PlatformRole
  revision: number
}

/** A table row: the assignment plus whether it is the signed-in user's own ("You", m17). */
export type RoleRow = RoleAssignment & { isCurrentUser: boolean }

/**
 * What one assign or change submits (`changeLearningPlatformRole`). The idempotency key belongs to
 * this snapshot: Retry with the same values reuses it, any edit gets a new one (§5.4).
 */
export type ChangeRoleValues = {
  /** Trimmed, 1–128 characters. */
  targetUserId: string
  role: PlatformRole
  /** The row's revision, or `null` for an account without a role. */
  expectedRevision: number | null
  /** Normalised with `normalizeRoleReason`. */
  reason: string
}

/** What one revoke submits (`revokeLearningPlatformRole`). */
export type RevokeRoleValues = {
  targetUserId: string
  expectedRevision: number
  reason: string
}

export type RoleReceiptKind = 'assigned' | 'changed' | 'unchanged' | 'revoked'

/** `ManagedLearningPlatformRole` as a receipt (m18). `role` and `revision` are `null` after a revoke. */
export type RoleReceipt = {
  kind: RoleReceiptKind
  userId: string
  role: PlatformRole | null
  revision: number | null
}

/**
 * Dialog states after a failed role write (m18, design README "Error codes and copy"):
 * - `network`: no answer; Retry sends the same key;
 * - `revision-conflict`: the row changed; "Reload" reads the list again;
 * - `last-admin`, `target-not-found`, `not-allowed`: the form stays, an edit can fix it;
 * - `admin-required`: a role code; the interceptor also reports it to the access port, Close only.
 */
export type RoleErrorState =
  | 'network'
  | 'revision-conflict'
  | 'last-admin'
  | 'target-not-found'
  | 'not-allowed'
  | 'admin-required'

const LINE_BREAK_OR_TAB = /[\r\n\t]+/g

/**
 * The backend rejects role reasons with line breaks or tabs (`INVALID_PLATFORM_ROLE_CHANGE`), while
 * the shared reason field is a textarea. Those characters become single spaces, then the reason is
 * trimmed like every other reason.
 */
export function normalizeRoleReason(reason: string): string {
  return reasonRules.normalize(reason.replace(LINE_BREAK_OR_TAB, ' '))
}

/**
 * Where an assignment goes in the loaded rows, which are sorted by user ID (the backend's cursor
 * order): its sorted index, or `null` when it sorts after the last loaded row while more pages
 * remain, because a later page will bring it.
 */
export function insertionIndex(
  rows: readonly RoleAssignment[],
  userId: string,
  hasNextPage: boolean
): number | null {
  const index = rows.findIndex((row) => row.userId > userId)
  if (index !== -1) return index
  return hasNextPage ? null : rows.length
}
