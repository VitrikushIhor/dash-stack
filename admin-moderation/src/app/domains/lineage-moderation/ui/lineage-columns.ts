import { CopyId, flexRenderComponent, type TableColumn } from '../../../shared/ui'
import { LINEAGE_BLOCK_COPY, type LineageEntry } from '../model'
import { LineageStatusBadge } from './lineage-status-badge'
import { LineageVisibilityBadge } from './lineage-visibility-badge'

const copy = LINEAGE_BLOCK_COPY

/** Grid widths of the five columns; the table scrolls sideways below their minimum (m22). */
export const LINEAGE_COLUMN_WIDTHS: readonly string[] = [
  'minmax(14rem, 2.6fr)',
  'minmax(9.5rem, 1.3fr)',
  'minmax(9.5rem, 1.3fr)',
  'minmax(6.5rem, 0.9fr)',
  'minmax(6.5rem, 0.9fr)',
]

/** Columns of the lineage preview table (m08): Title, Test ID, Author ID, Visibility, Status. */
export const LINEAGE_COLUMNS: readonly TableColumn<LineageEntry>[] = [
  { id: 'title', accessorKey: 'title', header: copy.titleColumn },
  {
    id: 'testId',
    header: copy.testIdColumn,
    cell: ({ row }) =>
      flexRenderComponent(CopyId, {
        inputs: { value: row.original.testId, label: copy.testIdLabel },
      }),
  },
  {
    id: 'authorUserId',
    header: copy.authorIdColumn,
    cell: ({ row }) => {
      const author = row.original.authorUserId
      return author === null
        ? copy.noAuthor
        : flexRenderComponent(CopyId, { inputs: { value: author, label: copy.authorIdLabel } })
    },
  },
  {
    id: 'visibility',
    header: copy.visibilityColumn,
    cell: ({ row }) =>
      flexRenderComponent(LineageVisibilityBadge, {
        inputs: { visibility: row.original.visibility },
      }),
  },
  {
    id: 'status',
    header: copy.statusColumn,
    cell: ({ row }) =>
      flexRenderComponent(LineageStatusBadge, {
        inputs: { isRestricted: row.original.isRestricted },
      }),
  },
]
