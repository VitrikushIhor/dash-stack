import { type ComponentProps } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LevelPill } from './level-pill'

const BANDS: [ComponentProps<typeof LevelPill>['level'], string][] = [
  ['A1', 'bg-success/10'],
  ['A2', 'bg-success/10'],
  ['B1', 'bg-primary/10'],
  ['B2', 'bg-primary/10'],
  ['C1', 'bg-chart-4/15'],
  ['C2', 'bg-chart-4/15'],
]

describe('LevelPill', () => {
  it.each(BANDS)('should show %s in its band colour', (level, band) => {
    render(<LevelPill level={level} />)

    expect(screen.getByText(level)).toHaveClass(band)
  })
})
