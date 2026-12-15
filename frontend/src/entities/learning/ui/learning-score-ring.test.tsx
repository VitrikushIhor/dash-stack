import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LearningScoreRing } from './learning-score-ring'

describe('LearningScoreRing', () => {
  it.each([0, 63, 100])('should_show_%i_percent_in_the_centre', (value) => {
    const { container } = render(<LearningScoreRing percentage={value} />)

    expect(container).toHaveTextContent(`${value}%`)
  })

  it('should_hide_the_ring_from_assistive_technology', () => {
    const { container } = render(<LearningScoreRing percentage={63} />)

    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })

  it('should_clamp_values_outside_the_range', () => {
    const { container } = render(<LearningScoreRing percentage={140} />)

    expect(container).toHaveTextContent('100%')
  })
})
