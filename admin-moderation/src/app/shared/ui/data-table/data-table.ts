import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { FlexRender, type RowData, injectTable } from '@tanstack/angular-table'
import { HlmTableImports } from '@spartan-ng/helm/table'
import { type TableColumn, coreTableFeatures } from './table-features'

@Component({
  selector: 'am-data-table',
  imports: [FlexRender, HlmTableImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './data-table.html',
})
export class DataTable<TData extends RowData> {
  readonly caption = input.required<string>()
  readonly columns = input.required<readonly TableColumn<TData>[]>()
  readonly data = input.required<readonly TData[]>()
  readonly getRowId = input<(row: TData, index: number) => string>()

  protected readonly table = injectTable<typeof coreTableFeatures, TData>(() => ({
    features: coreTableFeatures,
    columns: [...this.columns()],
    data: [...this.data()],
    getRowId: this.getRowId(),
  }))
}
