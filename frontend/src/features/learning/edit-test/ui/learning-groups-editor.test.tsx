import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createEmptyGroup } from '@/entities/learning'
import { LearningGroupsEditor } from './learning-groups-editor'

describe('LearningGroupsEditor', () => {
  it('should_render_each_group_with_its_tools_and_the_limits_helper', () => {
    render(
      <LearningGroupsEditor
        groups={[createEmptyGroup(), createEmptyGroup()]}
        onChange={vi.fn<() => void>()}
        requestConfirmation={vi.fn<() => void>()}
      />
    )

    expect(
      screen.getAllByRole('button', { name: 'Remove group' })
    ).toHaveLength(2)
    expect(screen.getByRole('heading', { name: /Group 2/ })).toBeVisible()
    expect(
      screen.getByText('Up to 20 groups and 100 questions.')
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('button', { name: 'Add question' })
    ).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Add group' })).toBeEnabled()
  })
})
