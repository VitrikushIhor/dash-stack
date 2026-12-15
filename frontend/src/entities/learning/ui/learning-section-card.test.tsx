import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LearningSectionCard } from './learning-section-card'

describe('LearningSectionCard', () => {
  it('should_render_children_in_a_rounded_bordered_card', () => {
    render(<LearningSectionCard>Card body</LearningSectionCard>)

    const card = screen.getByText('Card body').parentElement
    expect(card).toHaveClass('rounded-xl', 'border', 'bg-card')
  })

  it('should_render_the_header_and_footer_with_dividers', () => {
    render(
      <LearningSectionCard header='Card header' footer='Card footer'>
        Card body
      </LearningSectionCard>
    )

    expect(screen.getByText('Card header')).toHaveClass('border-b')
    expect(screen.getByText('Card footer')).toHaveClass('border-t')
  })

  it('should_skip_header_and_footer_wrappers_when_they_are_not_given', () => {
    const { container } = render(
      <LearningSectionCard>Card body</LearningSectionCard>
    )

    expect(container.querySelector('.border-b')).toBeNull()
    expect(container.querySelector('.border-t')).toBeNull()
  })
})
