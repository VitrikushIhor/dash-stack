import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CopySourceResults } from './learning-test-copy-source-picker-content'

describe('CopySourceResults', () => {
  it('should_offer_retry_when_copy_sources_fail_to_load', async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    render(
      <CopySourceResults
        sources={{
          data: undefined,
          isPending: false,
          isError: true,
          error: new Error('Request failed'),
          refetch,
        }}
        selectedTestId={null}
        selectedSnapshot={null}
        exercises={[]}
        isCopyPending={false}
        currentPage={1}
        pageCount={1}
        onSelect={vi.fn()}
        onPageChange={vi.fn()}
        onResetFilters={vi.fn()}
        onGoToLastPage={vi.fn()}
      />
    )

    expect(screen.getByText('Request failed')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(refetch).toHaveBeenCalledOnce()
  })
})
