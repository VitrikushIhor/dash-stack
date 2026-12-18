import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ImportDialog } from './import-dialog'

beforeAll(async () => {
  await import('./import-dialog-session')

  if (typeof window !== 'undefined') {
    window.HTMLElement.prototype.hasPointerCapture = vi.fn()
    window.HTMLElement.prototype.releasePointerCapture = vi.fn()
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
  }
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('import dialog', () => {
  it('should_correct_and_exclude_invalid_rows_before_confirming', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn().mockResolvedValue(true)

    render(<ImportDialog onConfirm={onConfirm} />, {
      wrapper: ({ children }) => (
        <NuqsTestingAdapter searchParams='?import-cards=true'>
          {children}
        </NuqsTestingAdapter>
      ),
    })

    await user.type(
      await screen.findByLabelText('Paste text'),
      'hello,meaning\nbad,\nomit,'
    )
    await user.click(screen.getByLabelText('Separator'))
    await user.click(screen.getByRole('option', { name: 'Comma' }))
    await user.click(screen.getByRole('button', { name: 'Preview' }))
    expect(
      screen.getByRole('button', { name: 'Import 3 cards' })
    ).toBeDisabled()
    await user.type(
      screen.getByLabelText('Definition, source row 2'),
      'corrected'
    )
    await user.click(screen.getByLabelText('Exclude source row 3'))
    await user.click(screen.getByRole('button', { name: 'Import 2 cards' }))
    expect(onConfirm).toHaveBeenCalledWith(
      expect.stringMatching(/^[a-f0-9-]{36}$/),
      [
        { term: 'hello', definition: 'meaning', example: null, imageUrl: null },
        { term: 'bad', definition: 'corrected', example: null, imageUrl: null },
      ]
    )
  })
  it('should_cancel_without_persisting', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()

    render(<ImportDialog onConfirm={onConfirm} />, {
      wrapper: ({ children }) => (
        <NuqsTestingAdapter searchParams='?import-cards=true'>
          {children}
        </NuqsTestingAdapter>
      ),
    })
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('should_reuse_the_unconfirmed_request_when_closed_and_reopened', async () => {
    const user = userEvent.setup()
    const onConfirm = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true)

    render(<ImportDialog onConfirm={onConfirm} />, {
      wrapper: ({ children }) => (
        <NuqsTestingAdapter searchParams='?import-cards=true' hasMemory>
          {children}
        </NuqsTestingAdapter>
      ),
    })

    await user.type(await screen.findByLabelText('Paste text'), 'hello,meaning')
    await user.click(screen.getByLabelText('Separator'))
    await user.click(screen.getByRole('option', { name: 'Comma' }))
    await user.click(screen.getByRole('button', { name: 'Preview' }))
    await user.click(screen.getByRole('button', { name: 'Import 1 cards' }))
    await screen.findByText(/Import was not confirmed/)

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(
      await screen.findByRole('button', { name: 'Import cards' })
    )
    await user.click(
      await screen.findByRole('button', { name: 'Import 1 cards' })
    )

    expect(onConfirm).toHaveBeenCalledTimes(2)
    expect(onConfirm.mock.calls[1]).toEqual(onConfirm.mock.calls[0])
  })

  it('should_unlock_cancel_when_the_not_confirmed_message_appears_on_a_slow_render', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn().mockResolvedValue(false)

    render(<ImportDialog onConfirm={onConfirm} />, {
      wrapper: ({ children }) => (
        <NuqsTestingAdapter searchParams='?import-cards=true'>
          {children}
        </NuqsTestingAdapter>
      ),
    })

    await user.type(await screen.findByLabelText('Paste text'), 'hello,meaning')
    await user.click(screen.getByLabelText('Separator'))
    await user.click(screen.getByRole('option', { name: 'Comma' }))
    await user.click(screen.getByRole('button', { name: 'Preview' }))

    // A clock that jumps 20 ms per read makes React's scheduler yield after
    // every commit, as it does on slow CPUs and under coverage instrumentation.
    let now = performance.now()
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 20))

    await user.click(screen.getByRole('button', { name: 'Import 1 cards' }))
    await screen.findByText(/Import was not confirmed/)

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
    expect(
      screen.queryByRole('button', { name: 'Importing…' })
    ).not.toBeInTheDocument()
  })
})
