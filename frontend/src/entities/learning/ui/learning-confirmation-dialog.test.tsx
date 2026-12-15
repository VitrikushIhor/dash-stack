import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
import { describe, expect, it, vi } from 'vitest'
import { useLearningConfirmation } from '../model/use-learning-confirmation'
import { LearningConfirmationDialog } from './learning-confirmation-dialog'

function Harness({
  onConfirm,
  action = 'publish',
}: {
  onConfirm: () => void
  action?: 'publish' | 'remove-question'
}) {
  const confirmation = useLearningConfirmation()
  return (
    <>
      <button
        onClick={() =>
          confirmation.request({
            action,
            title: 'Publish test',
            description: 'Publish the saved version?',
            onConfirm,
          })
        }
      >
        Publish
      </button>
      <LearningConfirmationDialog confirmation={confirmation} />
    </>
  )
}

function setup(
  searchParams = '?page=2',
  action: 'publish' | 'remove-question' = 'publish'
) {
  const onConfirm = vi.fn()
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
  const view = render(
    <NuqsTestingAdapter
      searchParams={searchParams}
      onUrlUpdate={onUrlUpdate}
      hasMemory
    >
      <Harness onConfirm={onConfirm} action={action} />
    </NuqsTestingAdapter>
  )
  return { ...view, onConfirm, onUrlUpdate }
}

describe('Learning URL confirmation', () => {
  it('should_put_only_the_action_in_the_url_and_execute_it_after_confirmation', async () => {
    const { onConfirm, onUrlUpdate } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Publish the saved version?'
    )
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled())
    expect(onUrlUpdate.mock.lastCall?.[0].queryString).toContain(
      'learning-confirm=publish'
    )
    expect(onConfirm).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1))
    expect(
      onUrlUpdate.mock.lastCall?.[0].searchParams.get('learning-confirm')
    ).toBeNull()
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get('page')).toBe('2')
  })

  it('should_cancel_without_executing_the_action', async () => {
    const { onConfirm } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    await screen.findByRole('alertdialog')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    )
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('should_not_reconstruct_or_execute_an_action_from_an_untrusted_url', () => {
    const { onConfirm } = setup('?learning-confirm=publish')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('should_not_execute_a_confirmed_action_after_its_page_unmounts', async () => {
    const { onConfirm, unmount } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    await screen.findByRole('alertdialog')
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    unmount()

    await Promise.resolve()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('should_style_the_confirm_button_as_destructive_only_for_delete_actions', async () => {
    const first = setup('?page=2', 'remove-question')
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(await screen.findByRole('button', { name: 'Continue' })).toHaveClass(
      'bg-destructive'
    )
    first.unmount()

    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(
      await screen.findByRole('button', { name: 'Continue' })
    ).not.toHaveClass('bg-destructive')
  })
})
