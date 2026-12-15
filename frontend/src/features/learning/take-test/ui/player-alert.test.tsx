import { fireEvent, render, screen } from '@testing-library/react'
import { Clock } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { PlayerAlert } from './player-alert'

describe('PlayerAlert', () => {
  it('should_render_the_message_and_run_the_action', () => {
    const onAction = vi.fn<() => void>()

    render(
      <PlayerAlert icon={Clock} actionLabel='Retry opening' onAction={onAction}>
        Opening expired
      </PlayerAlert>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Retry opening' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Opening expired')
    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it('should_not_render_an_action_button_without_a_label', () => {
    render(<PlayerAlert icon={Clock}>Something failed</PlayerAlert>)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
