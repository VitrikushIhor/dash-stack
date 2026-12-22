import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideRotateCw } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCard } from '@spartan-ng/helm/card'
import { PageHeader, StatePanel, TableSkeleton, VirtualTable } from '../../../shared/ui'
import { AuditLogStore } from '../data'
import { AUDIT_LOG_COPY, AUDIT_STATE_COPY, toAuditRow, type AuditRow } from '../model'
import { AUDIT_COLUMNS, AUDIT_COLUMN_WIDTHS } from '../ui'
import { ROW_HEIGHT, VISIBLE_ROWS, SKELETON_COLUMN_WIDTHS } from './audit-log.model'

/**
 * Audit log (`/audit`, `canReadAudit`, logic map §10.4, m19). Opening the page reads the newest 50
 * events; more only on "Load more", and Retry repeats the failed page. A page that comes back empty
 * while more remain shows only "Load more", never the empty state.
 */
@Component({
  selector: 'am-audit-log',
  imports: [
    NgIcon,
    HlmAlertImports,
    HlmButton,
    HlmCard,
    PageHeader,
    StatePanel,
    TableSkeleton,
    VirtualTable,
  ],
  providers: [AuditLogStore, provideIcons({ lucideRotateCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-5' },
  templateUrl: './audit-log.html',
})
export class AuditLog {
  protected readonly store = inject(AuditLogStore)

  protected readonly copy = AUDIT_LOG_COPY
  protected readonly states = AUDIT_STATE_COPY
  protected readonly columns = AUDIT_COLUMNS
  protected readonly columnWidths = AUDIT_COLUMN_WIDTHS
  protected readonly skeletonColumnWidths = SKELETON_COLUMN_WIDTHS
  protected readonly rowHeight = ROW_HEIGHT

  /** Relative times are computed against the moment the rows last changed (a page arrived). */
  protected readonly rows = computed((): readonly AuditRow[] => {
    const now = new Date()
    const canResolve = this.store.canResolve()
    return this.store.items().map((event) => toAuditRow(event, now, canResolve))
  })

  protected readonly viewportHeight = computed(
    () => Math.max(1, Math.min(this.store.itemCount(), VISIBLE_ROWS)) * ROW_HEIGHT
  )

  constructor() {
    this.store.load()
  }

  protected rowId(row: AuditRow): string {
    return row.id
  }
}
