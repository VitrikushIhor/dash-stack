import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { HlmCard } from '@spartan-ng/helm/card'
import { HlmSkeleton } from '@spartan-ng/helm/skeleton'
import { LOADING_LABEL } from './loading-label'
import { DEFAULT_COLUMN_WIDTHS } from './table-skeleton.model'

/** Placeholder for a table while its first page loads (m20 "Skeleton · tables"). */
@Component({
  selector: 'am-table-skeleton',
  imports: [HlmCard, HlmSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './table-skeleton.html',
})
export class TableSkeleton {
  readonly rows = input(6)
  readonly columnWidths = input<readonly string[]>(DEFAULT_COLUMN_WIDTHS)

  protected readonly loadingLabel = LOADING_LABEL
  protected readonly rowIndexes = computed(() => Array.from({ length: this.rows() }, (_, i) => i))
  protected readonly template = computed(() => this.columnWidths().join(' '))
}
