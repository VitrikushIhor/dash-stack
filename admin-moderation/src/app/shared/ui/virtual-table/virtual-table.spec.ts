import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { render, screen } from '@testing-library/angular'
import { type TableColumn, flexRenderComponent } from '../data-table'
import { VirtualTable } from './virtual-table'

type Row = { id: string }

@Component({
  selector: 'am-test-row-action',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button type="button" [attr.aria-label]="'Open ' + rowId()">Open</button>`,
})
class TestRowAction {
  readonly rowId = input.required<string>()
}

const columns: TableColumn<Row>[] = [
  { accessorKey: 'id', header: 'ID' },
  {
    id: 'actions',
    header: 'Actions',
    cell: ({ row }) => flexRenderComponent(TestRowAction, { inputs: { rowId: row.original.id } }),
  },
]

const data: Row[] = Array.from({ length: 5000 }, (_, index) => ({ id: `row-${index + 1}` }))

describe('VirtualTable', () => {
  async function setup(inputs: { hasNextPage?: boolean } = {}) {
    return render(VirtualTable<Row>, {
      inputs: {
        caption: 'Generated rows',
        columns,
        data,
        getRowId: (row: Row) => row.id,
        ...inputs,
      },
    })
  }

  it('names the table with its caption', async () => {
    await setup()
    expect(screen.getByRole('table', { name: 'Generated rows' })).toBeInTheDocument()
  })

  it('counts the header row and every loaded row in aria-rowcount', async () => {
    await setup()
    expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '5001')
  })

  it('reports an unknown row count while more pages exist', async () => {
    await setup({ hasNextPage: true })
    expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '-1')
  })

  it('marks the header as the first row', async () => {
    await setup()
    const [headerRow] = screen.getAllByRole('row')
    expect(headerRow).toHaveAttribute('aria-rowindex', '1')
  })

  it('exposes the column headers through ARIA roles', async () => {
    await setup()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent?.trim())).toEqual(
      ['ID', 'Actions']
    )
  })

  it('renders only a window of the 5,000 rows', async () => {
    await setup()
    expect(screen.getAllByRole('row').length).toBeLessThan(100)
  })
})
