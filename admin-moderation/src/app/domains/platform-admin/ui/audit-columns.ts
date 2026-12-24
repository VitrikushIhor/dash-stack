import { flexRenderComponent, type TableColumn } from '../../../shared/ui'
import { AUDIT_LOG_COPY, type AuditRow } from '../model'
import { AuditActorCell } from './audit-actor-cell'
import { AuditDateCell } from './audit-date-cell'
import { AuditReasonCell } from './audit-reason-cell'
import { AuditTargetCell } from './audit-target-cell'
import { AuditTextCell } from './audit-text-cell'
import { AuditWhenCell } from './audit-when-cell'

const copy = AUDIT_LOG_COPY

/**
 * Grid widths: When, Action, Actor, Target, Reason, Kept until. Together about 63.5 rem, the width
 * of the console's content column; below it the table scrolls sideways inside its card (m22).
 */
export const AUDIT_COLUMN_WIDTHS: readonly string[] = [
  'minmax(8.5rem, 0.8fr)',
  'minmax(9.5rem, 0.9fr)',
  'minmax(9rem, 0.8fr)',
  'minmax(14rem, 1.2fr)',
  'minmax(12rem, 1.6fr)',
  'minmax(6.5rem, 0.6fr)',
]

/** Columns of the audit table (m19). */
export const AUDIT_COLUMNS: readonly TableColumn<AuditRow>[] = [
  {
    id: 'when',
    header: copy.whenColumn,
    cell: ({ row }) => flexRenderComponent(AuditWhenCell, { inputs: { when: row.original.when } }),
  },
  {
    id: 'action',
    header: copy.actionColumn,
    cell: ({ row }) =>
      flexRenderComponent(AuditTextCell, { inputs: { text: row.original.action } }),
  },
  {
    id: 'actor',
    header: copy.actorColumn,
    cell: ({ row }) =>
      flexRenderComponent(AuditActorCell, { inputs: { actor: row.original.actor } }),
  },
  {
    id: 'target',
    header: copy.targetColumn,
    cell: ({ row }) =>
      flexRenderComponent(AuditTargetCell, { inputs: { target: row.original.target } }),
  },
  {
    id: 'reason',
    header: copy.reasonColumn,
    cell: ({ row }) =>
      flexRenderComponent(AuditReasonCell, {
        inputs: { reason: row.original.reason, caseId: row.original.resolveCaseId },
      }),
  },
  {
    id: 'keptUntil',
    header: copy.keptUntilColumn,
    cell: ({ row }) =>
      flexRenderComponent(AuditDateCell, { inputs: { date: row.original.keptUntil } }),
  },
]
