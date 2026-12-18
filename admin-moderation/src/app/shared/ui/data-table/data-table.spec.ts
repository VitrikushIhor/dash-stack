import { render, screen, within } from '@testing-library/angular'
import { DataTable } from './data-table'
import type { TableColumn } from './table-features'

type Row = { id: string; title: string }

const columns: TableColumn<Row>[] = [
  { accessorKey: 'id', header: 'ID' },
  { accessorKey: 'title', header: 'Title' },
]

const data: Row[] = [
  { id: 'a', title: 'First' },
  { id: 'b', title: 'Second' },
]

describe('DataTable', () => {
  async function setup() {
    return render(DataTable<Row>, {
      inputs: { caption: 'Sample rows', columns, data, getRowId: (row: Row) => row.id },
    })
  }

  it('names the table with a caption', async () => {
    await setup()
    expect(screen.getByRole('table', { name: 'Sample rows' })).toBeInTheDocument()
  })

  it('renders column headers with col scope', async () => {
    await setup()
    const headers = screen.getAllByRole('columnheader')
    expect(headers.map((header) => header.textContent?.trim())).toEqual(['ID', 'Title'])
    expect(headers.every((header) => header.getAttribute('scope') === 'col')).toBe(true)
  })

  it('renders one body row per data item', async () => {
    await setup()
    const rows = screen.getAllByRole('row').slice(1)
    expect(within(rows[1]).getByRole('cell', { name: 'Second' })).toBeInTheDocument()
    expect(rows).toHaveLength(2)
  })
})
