import { type RoleRow } from '../model'

export function rowKey(row: RoleRow | null): string {
  return row === null ? '' : `${row.userId}:${row.role}:${row.revision}`
}
