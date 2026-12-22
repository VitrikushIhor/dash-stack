import { DEFAULT_ASSIGN_ROLE, type PlatformRole } from '../model'
import type { ChangeRoleTarget } from './role-dialog-target'

export type ChangeRoleForm = { userId: string; role: PlatformRole; reason: string }

export const USER_ID_INPUT_ID = 'am-role-user-id'

export const ROLE_TRIGGER_ID = 'am-role-select'

export function initialForm(target: ChangeRoleTarget | null): ChangeRoleForm {
  return target?.kind === 'change'
    ? { userId: target.row.userId, role: target.row.role, reason: '' }
    : { userId: '', role: DEFAULT_ASSIGN_ROLE, reason: '' }
}

export function targetKey(target: ChangeRoleTarget | null): string {
  if (target === null) return ''
  return target.kind === 'assign'
    ? `assign:${target.session}`
    : `change:${target.row.userId}:${target.row.role}:${target.row.revision}`
}
