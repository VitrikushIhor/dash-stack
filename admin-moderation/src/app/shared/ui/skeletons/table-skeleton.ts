import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { HlmCard } from '@spartan-ng/helm/card'
import { HlmSkeleton } from '@spartan-ng/helm/skeleton'
import { LOADING_LABEL } from './loading-label'

const DEFAULT_COLUMN_WIDTHS = ['2fr', '1fr', '1fr', '1fr'] as const

/** Placeholder for a table while its first page loads (m20 "Skeleton · tables"). */
@Component({
  selector: 'am-table-skeleton',
  imports: [HlmCard, HlmSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section hlmCard class="gap-4 px-6">
      @for (row of rowIndexes(); track row) {
        <div class="grid gap-4" aria-hidden="true" [style.grid-template-columns]="template()">
          @for (column of columnWidths(); track $index) {
            <hlm-skeleton class="h-4" />
          }
        </div>
      }
      <span role="status" class="sr-only">{{ loadingLabel }}</span>
    </section>
  `,
})
export class TableSkeleton {
  readonly rows = input(6)
  readonly columnWidths = input<readonly string[]>(DEFAULT_COLUMN_WIDTHS)

  protected readonly loadingLabel = LOADING_LABEL
  protected readonly rowIndexes = computed(() => Array.from({ length: this.rows() }, (_, i) => i))
  protected readonly template = computed(() => this.columnWidths().join(' '))
}
