import {
  CdkFixedSizeVirtualScroll,
  CdkVirtualForOf,
  CdkVirtualScrollViewport,
} from '@angular/cdk/scrolling'
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { FlexRender, type Row, type RowData, injectTable } from '@tanstack/angular-table'
import { type CoreTableFeatures, type TableColumn, coreTableFeatures } from '../data-table'
import { HEADER_ROW_COUNT, UNKNOWN_ROW_COUNT } from './virtual-table.model'

let nextCaptionId = 0

@Component({
  selector: 'am-virtual-table',
  imports: [FlexRender, CdkVirtualScrollViewport, CdkFixedSizeVirtualScroll, CdkVirtualForOf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './virtual-table.html',
})
export class VirtualTable<TData extends RowData> {
  readonly caption = input.required<string>()
  readonly columns = input.required<readonly TableColumn<TData>[]>()
  readonly data = input.required<readonly TData[]>()
  readonly getRowId = input<(row: TData, index: number) => string>()
  readonly hasNextPage = input(false)
  readonly rowHeight = input(44)
  readonly viewportHeight = input(440)
  readonly columnWidths = input<readonly string[]>()

  protected readonly HEADER_ROW_COUNT = HEADER_ROW_COUNT
  protected readonly captionId = `am-virtual-table-caption-${nextCaptionId++}`

  protected readonly table = injectTable<CoreTableFeatures, TData>(() => ({
    features: coreTableFeatures,
    columns: [...this.columns()],
    data: [...this.data()],
    getRowId: this.getRowId(),
  }))

  protected readonly rows = computed(() => this.table.getRowModel().rows)

  protected readonly ariaRowCount = computed(() =>
    this.hasNextPage() ? UNKNOWN_ROW_COUNT : this.rows().length + HEADER_ROW_COUNT
  )

  protected readonly gridTemplateColumns = computed(() => {
    const widths = this.columnWidths()
    return widths ? widths.join(' ') : `repeat(${this.columns().length}, minmax(0, 1fr))`
  })

  protected trackRow(_index: number, row: Row<CoreTableFeatures, TData>): string {
    return row.id
  }
}
