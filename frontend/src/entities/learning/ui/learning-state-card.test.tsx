import { render, screen } from '@testing-library/react'
import { Lock } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import {
  LEARNING_STATE_CARD_HEADING,
  LEARNING_STATE_CARD_VARIANT,
  LearningStateCard,
} from './learning-state-card'
import {
  LEARNING_PILL_TONE,
  type LearningPillTone,
} from './learning-status-pill'

describe('LearningStateCard', () => {
  it.each<LearningPillTone>(Object.values(LEARNING_PILL_TONE))(
    'should_render_the_title_and_description_for_the_%s_tone',
    (tone) => {
      render(
        <LearningStateCard
          icon={Lock}
          tone={tone}
          title='Sign in'
          description='Only the author can do this.'
        />
      )

      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeVisible()
      expect(screen.getByText('Only the author can do this.')).toBeVisible()
    }
  )

  it('should_render_actions_and_a_top_level_heading_on_request', () => {
    render(
      <LearningStateCard
        icon={Lock}
        title='Locked'
        heading={LEARNING_STATE_CARD_HEADING.H1}
        variant={LEARNING_STATE_CARD_VARIANT.DASHED}
        actions={<button type='button'>Continue</button>}
      />
    )

    expect(
      screen.getByRole('heading', { level: 1, name: 'Locked' })
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeVisible()
  })
})
