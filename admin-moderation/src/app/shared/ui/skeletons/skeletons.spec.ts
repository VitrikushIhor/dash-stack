import { render, screen } from '@testing-library/angular'
import { ReviewSkeleton } from './review-skeleton'
import { TableSkeleton } from './table-skeleton'

describe('TableSkeleton', () => {
  it('should announce loading through a status', async () => {
    await render(TableSkeleton)
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
  })

  it('should render six rows of four columns by default', async () => {
    const { container } = await render(TableSkeleton)
    expect(container.querySelectorAll('[data-slot=skeleton]')).toHaveLength(24)
  })

  it('should follow the given row count and column widths', async () => {
    const { container } = await render(TableSkeleton, {
      inputs: { rows: 3, columnWidths: ['1fr', '1fr'] },
    })
    expect(container.querySelectorAll('[data-slot=skeleton]')).toHaveLength(6)
  })

  it('should hide the placeholder bars from assistive technology', async () => {
    await render(TableSkeleton)
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('row')).toBeNull()
  })
})

describe('ReviewSkeleton', () => {
  it('should announce loading through a status', async () => {
    await render(ReviewSkeleton)
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
  })

  it('should draw the title, badges and three content blocks', async () => {
    const { container } = await render(ReviewSkeleton)
    expect(container.querySelectorAll('[data-slot=skeleton]')).toHaveLength(7)
  })
})
