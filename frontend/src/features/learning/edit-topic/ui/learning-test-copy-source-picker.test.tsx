import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  type topicAuthoringApi,
  useLearningTestCopySources as useCopySources,
} from '@/entities/learning'
import { LearningTestCopySourcePicker } from './learning-test-copy-source-picker'

vi.mock('@/entities/learning', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/learning')>()),
  useLearningTestCopySources: vi.fn(),
}))

describe('LearningTestCopySourcePicker', () => {
  it('should_allow_returning_from_an_empty_last_page', async () => {
    const source = {
      testId: 'test-1',
      snapshot: 'PUBLISHED' as const,
      revision: 2,
      title: 'Future forms',
      description: '',
      englishLevel: 'B1' as const,
      isOwnedByActor: false,
    }
    vi.mocked(useCopySources).mockImplementation((_actorId, filters) => {
      const data: Awaited<
        ReturnType<typeof topicAuthoringApi.searchCopySources>
      > = {
        items: filters.page === 1 ? [source] : [],
        totalCount: 21,
        page: filters.page,
        pageSize: filters.pageSize,
      }
      return {
        data,
        isPending: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as Pick<
        ReturnType<typeof useCopySources>,
        'data' | 'isPending' | 'isError' | 'error' | 'refetch'
      > as ReturnType<typeof useCopySources>
    })

    render(
      <LearningTestCopySourcePicker
        actorId='author-1'
        disabled={false}
        pendingCopy={null}
        exerciseCount={0}
        isCopying={false}
        onCopy={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Add exercise' }))
    expect(await screen.findByText('Future forms')).toBeInTheDocument()
    expect(screen.getByRole('dialog').textContent).toContain('Page 1 of 2')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText(/No tests on this page/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))

    expect(await screen.findByText('Future forms')).toBeInTheDocument()
    expect(screen.getByRole('dialog').textContent).toContain('Page 1 of 2')
  })
})
