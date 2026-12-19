import type { RoleRow } from '../model'

/**
 * What the assign/change dialog is open for. `session` changes after each successful assign, so
 * the next "Assign role…" starts with an empty form; reopening after Cancel keeps what was typed.
 */
export type ChangeRoleTarget =
  { kind: 'assign'; session: number } | { kind: 'change'; row: RoleRow }
