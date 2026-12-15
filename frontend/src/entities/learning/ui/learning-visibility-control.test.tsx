import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { LearningVisibilityControl, VISIBILITY_CONTROL_LAYOUT } from '../index'

function renderControl(layout?: 'inline' | 'stacked') {
  render(
    <LearningVisibilityControl
      layout={layout}
      visibility=''
      onVisibilityChange={vi.fn<() => void>()}
      selectDisabled={false}
      canChangeVisibility
      isChangingVisibility={false}
      hasPendingVisibility={false}
      onChangeVisibility={vi.fn<() => void>()}
    />
  )
}

describe('LearningVisibilityControl', () => {
  it('should_not_show_a_visible_label_in_the_inline_layout', () => {
    renderControl()

    expect(screen.queryByText('Visibility')).not.toBeInTheDocument()
    expect(
      screen.getByRole('combobox', { name: 'Set visibility' })
    ).toBeInTheDocument()
  })

  it('should_show_a_visible_label_in_the_stacked_layout', () => {
    renderControl(VISIBILITY_CONTROL_LAYOUT.STACKED)

    expect(screen.getByText('Visibility')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Change visibility' })
    ).toBeEnabled()
  })
})
