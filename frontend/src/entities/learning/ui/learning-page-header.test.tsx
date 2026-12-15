import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LearningPageHeader } from './learning-page-header'

describe('LearningPageHeader', () => {
  it('should_render_eyebrow_title_description_and_actions', () => {
    render(
      <LearningPageHeader
        eyebrow='Learning'
        title='Tests'
        description='Browse public tests.'
        actions={<button type='button'>Create a test</button>}
      />
    )

    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Tests' })
    ).toHaveClass('text-3xl', 'font-semibold')
    expect(screen.getByText('Learning')).toHaveClass('text-muted-foreground')
    expect(screen.getByText('Browse public tests.')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Create a test' })
    ).toBeInTheDocument()
  })

  it('should_omit_the_description_and_actions_when_they_are_not_given', () => {
    render(<LearningPageHeader eyebrow='Learning' title='My tests' />)

    expect(
      screen.getByRole('heading', { name: 'My tests' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
