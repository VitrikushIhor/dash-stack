import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { LearningEnglishLevel } from '../model/learning-english-level'
import {
  LearningLevelPill,
  toLearningEnglishLevel,
} from './learning-level-pill'
import { LearningPointsPill } from './learning-points-pill'
import {
  LEARNING_PILL_TONE,
  type LearningPillTone,
  LearningStatusPill,
} from './learning-status-pill'

const TONE_CLASSES: [LearningPillTone, string][] = [
  [LEARNING_PILL_TONE.SUCCESS, 'bg-success/10'],
  [LEARNING_PILL_TONE.WARNING, 'bg-warning/20'],
  [LEARNING_PILL_TONE.DESTRUCTIVE, 'bg-destructive/10'],
  [LEARNING_PILL_TONE.NEUTRAL, 'bg-muted'],
  [LEARNING_PILL_TONE.PRIMARY, 'bg-primary/10'],
]

const LEVEL_BANDS: [LearningEnglishLevel, string][] = [
  ['A1', 'bg-success/10'],
  ['A2', 'bg-success/10'],
  ['B1', 'bg-primary/10'],
  ['B2', 'bg-primary/10'],
  ['C1', 'bg-chart-4/15'],
  ['C2', 'bg-chart-4/15'],
]

describe('LearningStatusPill', () => {
  it.each(TONE_CLASSES)('should_style_the_%s_tone', (tone, className) => {
    render(<LearningStatusPill tone={tone}>Status text</LearningStatusPill>)

    expect(screen.getByText('Status text')).toHaveClass(
      className,
      'rounded-full'
    )
  })
})

describe('LearningLevelPill', () => {
  it.each(LEVEL_BANDS)('should_show_%s_in_its_band_colour', (level, band) => {
    render(<LearningLevelPill level={level} />)

    expect(screen.getByText(level)).toHaveClass(band)
  })

  it('should_show_no_level_in_a_neutral_pill', () => {
    render(<LearningLevelPill level={null} />)

    expect(screen.getByText('No level')).toHaveClass(
      'bg-muted',
      'text-muted-foreground'
    )
  })
})

describe('LearningPointsPill', () => {
  it('should_use_success_when_all_points_are_earned', () => {
    render(<LearningPointsPill earned={2} max={2} />)

    expect(screen.getByText('2 / 2 points')).toHaveClass('bg-success/10')
  })

  it('should_use_warning_when_points_are_partial', () => {
    render(<LearningPointsPill earned={1} max={2} />)

    expect(screen.getByText('1 / 2 points')).toHaveClass('bg-warning/20')
  })

  it('should_use_destructive_when_no_points_are_earned', () => {
    render(<LearningPointsPill earned={0} max={2} />)

    expect(screen.getByText('0 / 2 points')).toHaveClass('bg-destructive/10')
  })
})

describe('toLearningEnglishLevel', () => {
  it('should_return_a_known_level', () => {
    expect(toLearningEnglishLevel('C1')).toBe('C1')
  })

  it.each([null, 'D9', ''])('should_return_null_for_%s', (value) => {
    expect(toLearningEnglishLevel(value)).toBeNull()
  })
})
