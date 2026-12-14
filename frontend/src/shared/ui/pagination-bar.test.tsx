import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PaginationBar } from './pagination-bar'

function renderBar(currentPage: number, pageCount: number) {
  const onPageChange = vi.fn<(page: number) => void>()
  render(
    <PaginationBar
      ariaLabel='Results pages'
      currentPage={currentPage}
      pageCount={pageCount}
      onPageChange={onPageChange}
    />
  )
  return onPageChange
}

describe('PaginationBar', () => {
  it('should_show_the_current_page_and_disable_previous_on_the_first_page', () => {
    renderBar(1, 3)

    expect(screen.getByText('Page 1 of 3')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled()
  })

  it('should_request_the_next_page_when_next_is_clicked', async () => {
    const onPageChange = renderBar(1, 3)

    await userEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it('should_request_the_previous_page_and_disable_next_on_the_last_page', async () => {
    const onPageChange = renderBar(3, 3)

    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Previous' }))

    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it('should_disable_both_buttons_while_pending', () => {
    render(
      <PaginationBar
        ariaLabel='Results pages'
        currentPage={2}
        pageCount={3}
        isPending
        onPageChange={vi.fn()}
      />
    )

    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })
})
