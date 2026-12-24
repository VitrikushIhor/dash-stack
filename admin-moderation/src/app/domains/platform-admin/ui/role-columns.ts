import { flexRenderComponent, type TableColumn } from '../../../shared/ui'
import { PLATFORM_ROLES_COPY, type RoleRow } from '../model'
import { RoleActionsCell } from './role-actions-cell'
import { RoleActionsHeader } from './role-actions-header'
import { RoleBadge } from './role-badge'
import { RoleUserCell } from './role-user-cell'

const copy = PLATFORM_ROLES_COPY

/** What the row buttons do; the page opens its dialogs. */
export type RoleRowActions = {
  changeRole: (row: RoleRow) => void
  revoke: (row: RoleRow) => void
}

/** Grid widths: User ID, Role, actions; the table scrolls sideways below their minimum (m22). */
export const ROLE_COLUMN_WIDTHS: readonly string[] = [
  'minmax(23rem, 1.6fr)',
  'minmax(11rem, 1fr)',
  'minmax(13.5rem, auto)',
]

/** Columns of the roles table (m17): User ID ("You"), Role badge, row actions. */
export function roleColumns(actions: RoleRowActions): readonly TableColumn<RoleRow>[] {
  return [
    {
      id: 'userId',
      header: copy.userIdColumn,
      cell: ({ row }) =>
        flexRenderComponent(RoleUserCell, {
          inputs: { userId: row.original.userId, isCurrentUser: row.original.isCurrentUser },
        }),
    },
    {
      id: 'role',
      header: copy.roleColumn,
      cell: ({ row }) => flexRenderComponent(RoleBadge, { inputs: { role: row.original.role } }),
    },
    {
      id: 'actions',
      header: () => flexRenderComponent(RoleActionsHeader),
      cell: ({ row }) =>
        flexRenderComponent(RoleActionsCell, {
          inputs: { userId: row.original.userId },
          outputs: {
            changeRole: () => actions.changeRole(row.original),
            revoke: () => actions.revoke(row.original),
          },
        }),
    },
  ]
}
