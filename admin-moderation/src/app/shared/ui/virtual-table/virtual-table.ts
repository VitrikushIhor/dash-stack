import {
  CdkFixedSizeVirtualScroll,
  CdkVirtualForOf,
  CdkVirtualScrollViewport,
} from '@angular/cdk/scrolling'
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { FlexRender, type Row, type RowData, injectTable } from '@tanstack/angular-table'
import { type CoreTableFeatures, type TableColumn, coreTableFeatures } from '../data-table'

const HEADER_ROW_COUNT = 1
const UNKNOWN_ROW_COUNT = -1
let nextCaptionId = 0

@Component({
  selector: 'am-virtual-table',
  imports: [FlexRender, CdkVirtualScrollViewport, CdkFixedSizeVirtualScroll, CdkVirtualForOf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      role="table"
      class="border-border bg-card text-card-foreground w-full overflow-hidden rounded-md border text-sm"
      [attr.aria-labelledby]="captionId"
      [attr.aria-rowcount]="ariaRowCount()"
    >
      <span class="sr-only" [id]="captionId">{{ caption() }}</span>
      <div role="rowgroup" class="bg-card overflow-y-hidden [scrollbar-gutter:stable]">
        @for (headerGroup of table.getHeaderGroups(); track headerGroup.id) {
          <div
            role="row"
            aria-rowindex="1"
            class="border-border text-muted-foreground grid items-center border-b px-2 font-medium"
            [style.grid-template-columns]="gridTemplateColumns()"
            [style.height.px]="rowHeight()"
          >
            @for (header of headerGroup.headers; track header.id) {
              <div role="columnheader" class="truncate px-2">
                @if (!header.isPlaceholder) {
                  <ng-container *flexRenderHeader="header; let content">{{ content }}</ng-container>
                }
              </div>
            }
          </div>
        }
      </div>
      <cdk-virtual-scroll-viewport
        role="rowgroup"
        class="[scrollbar-gutter:stable]"
        [itemSize]="rowHeight()"
        [style.height.px]="viewportHeight()"
      >
        <div
          *cdkVirtualFor="let row of rows(); let index = index; trackBy: trackRow"
          role="row"
          class="border-border hover:bg-muted/50 grid items-center border-b px-2"
          [attr.aria-rowindex]="index + HEADER_ROW_COUNT + 1"
          [style.grid-template-columns]="gridTemplateColumns()"
          [style.height.px]="rowHeight()"
        >
          @for (cell of row.getAllCells(); track cell.id) {
            <div role="cell" class="truncate px-2">
              <ng-container *flexRenderCell="cell; let content">{{ content }}</ng-container>
            </div>
          }
        </div>
      </cdk-virtual-scroll-viewport>
    </div>
  `,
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
