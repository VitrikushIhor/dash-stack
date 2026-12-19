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

const ROW_HEIGHT = 64
const VISIBLE_ROWS = 10
const SKELETON_COLUMN_WIDTHS: readonly string[] = [
  '0.9fr',
  '1fr',
  '0.9fr',
  '1.2fr',
  '1.6fr',
  '0.6fr',
]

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
  template: `
    <am-page-header
      [eyebrow]="copy.eyebrow"
      [title]="copy.title"
      [description]="copy.description"
    />

    @switch (store.viewState()) {
      @case ('loading') {
        <am-table-skeleton [rows]="8" [columnWidths]="skeletonColumnWidths" />
      }
      @case ('ready') {
        @if (rows().length > 0) {
          <!-- The table needs 63.5 rem, so below 1440 px it scrolls inside its card (m22). -->
          <p class="text-muted-foreground -mt-2 text-[0.8125rem] min-[90rem]:hidden">
            {{ copy.scrollHint }}
          </p>
          <div class="overflow-x-auto">
            <am-virtual-table
              class="block min-w-[63.5rem]"
              [caption]="copy.tableCaption"
              [columns]="columns"
              [data]="rows()"
              [getRowId]="rowId"
              [hasNextPage]="store.hasNextPage()"
              [rowHeight]="rowHeight"
              [viewportHeight]="viewportHeight()"
              [columnWidths]="columnWidths"
            />
          </div>
        }

        @if (store.pageError()) {
          <div hlmAlert variant="destructive" class="bg-destructive/10 border-destructive/20">
            <p hlmAlertTitle class="font-semibold">{{ states.networkError.title }}</p>
            <div class="flex flex-col items-start gap-2.5">
              <p hlmAlertDescription class="text-foreground text-[0.8125rem]">
                {{ states.networkError.detail }}
              </p>
              <button
                hlmBtn
                type="button"
                variant="outline"
                size="sm"
                class="bg-card"
                (click)="store.load()"
              >
                <ng-icon name="lucideRotateCw" aria-hidden="true" />
                {{ copy.retry }}
              </button>
            </div>
          </div>
        } @else if (store.hasNextPage()) {
          <button
            hlmBtn
            type="button"
            variant="outline"
            class="self-center"
            [attr.aria-busy]="store.isPending() || null"
            [disabled]="store.isPending()"
            (click)="store.loadMore()"
          >
            {{ copy.loadMore }}
          </button>
        }
      }
      @case ('empty') {
        <section hlmCard class="items-center px-6 py-8 text-center" role="status">
          <p class="text-muted-foreground text-sm">{{ copy.empty }}</p>
        </section>
      }
      @case ('network-error') {
        <am-state-panel
          kind="network-error"
          [title]="states.networkError.title"
          [detail]="states.networkError.detail"
        >
          <button hlmBtn type="button" variant="outline" (click)="store.load()">
            <ng-icon name="lucideRotateCw" aria-hidden="true" />
            {{ copy.retry }}
          </button>
        </am-state-panel>
      }
      @case ('admin-required') {
        <am-state-panel kind="denied" [title]="states.adminRequired.title" />
      }
    }
  `,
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
