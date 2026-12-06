import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { LearningMaterialDocument } from '../model/learning-topic-content.schema'
import { LearningTopicMaterialsEditor } from './learning-topic-materials-editor'

const materials: LearningMaterialDocument = {
  schemaVersion: 1,
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'First block' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Second block' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Third block' }] },
  ],
}

describe('LearningTopicMaterialsEditor', () => {
  it('should_move_focus_to_an_enabled_control_when_a_block_reaches_the_first_position', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    const { rerender } = render(
      <LearningTopicMaterialsEditor materials={materials} onChange={onChange} />
    )

    await user.click(
      screen.getByRole('button', { name: 'Move material block 2 up' })
    )
    const reordered = onChange.mock.calls[0]?.[0]
    expect(reordered).toBeDefined()
    if (!reordered) throw new Error('The reorder callback was not called')
    rerender(
      <LearningTopicMaterialsEditor materials={reordered} onChange={onChange} />
    )

    const focusedButton = screen.getByRole('button', {
      name: 'Move material block 1 down',
    })
    expect(document.activeElement).toBe(focusedButton)
    expect(focusedButton).toBeEnabled()
  })

  it('should_move_focus_to_an_enabled_control_when_a_block_reaches_the_last_position', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    const { rerender } = render(
      <LearningTopicMaterialsEditor materials={materials} onChange={onChange} />
    )

    await user.click(
      screen.getByRole('button', { name: 'Move material block 2 down' })
    )
    const reordered = onChange.mock.calls[0]?.[0]
    expect(reordered).toBeDefined()
    if (!reordered) throw new Error('The reorder callback was not called')
    rerender(
      <LearningTopicMaterialsEditor materials={reordered} onChange={onChange} />
    )

    const focusedButton = screen.getByRole('button', {
      name: 'Move material block 3 up',
    })
    expect(document.activeElement).toBe(focusedButton)
    expect(focusedButton).toBeEnabled()
  })

  it('should_keep_the_moved_block_and_its_focused_controls_together', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    const { rerender } = render(
      <LearningTopicMaterialsEditor materials={materials} onChange={onChange} />
    )

    const moveButton = screen.getByRole('button', {
      name: 'Move material block 1 down',
    })
    await user.click(moveButton)

    const reordered = onChange.mock.calls[0]?.[0]
    expect(reordered).toBeDefined()
    if (!reordered) throw new Error('The reorder callback was not called')
    expect(reordered.content).toEqual([
      materials.content[1],
      materials.content[0],
      materials.content[2],
    ])
    rerender(
      <LearningTopicMaterialsEditor materials={reordered} onChange={onChange} />
    )

    expect(document.activeElement).toBe(moveButton)
    expect(moveButton).toHaveAccessibleName('Move material block 2 down')
    expect(
      screen.getAllByRole('textbox', { name: 'Text segment 1' })[0]
    ).toHaveValue('Second block')
    expect(
      screen.getAllByRole('textbox', { name: 'Text segment 1' })[1]
    ).toHaveValue('First block')
  })

  it('should_focus_an_adjacent_block_when_removing_a_material_block', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    const { rerender } = render(
      <LearningTopicMaterialsEditor materials={materials} onChange={onChange} />
    )

    await user.click(
      screen.getByRole('button', { name: 'Remove material block 2' })
    )
    const updated = onChange.mock.calls[0]?.[0]
    expect(updated).toBeDefined()
    if (!updated) throw new Error('The remove callback was not called')
    rerender(
      <LearningTopicMaterialsEditor materials={updated} onChange={onChange} />
    )

    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Remove material block 2' })
    )
  })

  it('should_focus_add_heading_when_removing_the_last_material_block', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    const firstBlock = materials.content[0]
    if (!firstBlock) throw new Error('The material fixture is empty')
    const onlyBlock: LearningMaterialDocument = {
      ...materials,
      content: [firstBlock],
    }
    const { rerender } = render(
      <LearningTopicMaterialsEditor materials={onlyBlock} onChange={onChange} />
    )

    await user.click(
      screen.getByRole('button', { name: 'Remove material block 1' })
    )
    const updated = onChange.mock.calls[0]?.[0]
    expect(updated).toBeDefined()
    if (!updated) throw new Error('The remove callback was not called')
    rerender(
      <LearningTopicMaterialsEditor materials={updated} onChange={onChange} />
    )

    const addHeading = screen.getByRole('button', { name: 'Add heading' })
    expect(document.activeElement).toBe(addHeading)
  })
})
