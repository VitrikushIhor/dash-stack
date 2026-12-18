import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { FlexRender, type RowData, injectTable } from '@tanstack/angular-table'
import { HlmTableImports } from '@spartan-ng/helm/table'
import { type TableColumn, coreTableFeatures } from './table-features'

@Component({
  selector: 'am-data-table',
  imports: [FlexRender, HlmTableImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div hlmTableContainer>
      <table hlmTable>
        <caption hlmCaption class="sr-only">
          {{
            caption()
          }}
        </caption>
        <thead hlmTHead>
          @for (headerGroup of table.getHeaderGroups(); track headerGroup.id) {
            <tr hlmTr>
              @for (header of headerGroup.headers; track header.id) {
                <th hlmTh scope="col">
                  @if (!header.isPlaceholder) {
                    <ng-container *flexRenderHeader="header; let content">{{
                      content
                    }}</ng-container>
                  }
                </th>
              }
            </tr>
          }
        </thead>
        <tbody hlmTBody>
          @for (row of table.getRowModel().rows; track row.id) {
            <tr hlmTr>
              @for (cell of row.getAllCells(); track cell.id) {
                <td hlmTd>
                  <ng-container *flexRenderCell="cell; let content">{{ content }}</ng-container>
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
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
