import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { LearningMaterialInlineNode } from '../model/learning-topic-content.schema'
import { LearningMaterialInlineEditor } from './learning-material-inline-editor'

describe('LearningMaterialInlineEditor', () => {
  it('should_preserve_entered_line_breaks_as_hard_break_nodes', () => {
    const onChange = vi.fn<(nodes: LearningMaterialInlineNode[]) => void>()
    render(
      <LearningMaterialInlineEditor
        nodes={[
          {
            type: 'text',
            text: 'first',
            marks: [{ type: 'italic' }],
          },
        ]}
        onChange={onChange}
      />
    )

    fireEvent.change(screen.getByRole('textbox', { name: 'Text segment 1' }), {
      target: { value: 'first\nsecond\r\nthird' },
    })

    expect(onChange).toHaveBeenCalledWith([
      { type: 'text', text: 'first', marks: [{ type: 'italic' }] },
      { type: 'hardBreak' },
      { type: 'text', text: 'second', marks: [{ type: 'italic' }] },
      { type: 'hardBreak' },
      { type: 'text', text: 'third', marks: [{ type: 'italic' }] },
    ])
  })

  it('should_keep_text_without_line_breaks_in_one_text_node', () => {
    const onChange = vi.fn<(nodes: LearningMaterialInlineNode[]) => void>()
    render(
      <LearningMaterialInlineEditor
        nodes={[{ type: 'text', text: 'before' }]}
        onChange={onChange}
      />
    )

    fireEvent.change(screen.getByRole('textbox', { name: 'Text segment 1' }), {
      target: { value: 'after' },
    })

    expect(onChange).toHaveBeenCalledWith([{ type: 'text', text: 'after' }])
  })

  it('should_allow_typing_into_an_empty_paragraph_and_preserve_new_lines', () => {
    const onChange = vi.fn<(nodes: LearningMaterialInlineNode[]) => void>()
    render(<LearningMaterialInlineEditor nodes={[]} onChange={onChange} />)

    fireEvent.change(screen.getByRole('textbox', { name: 'Text segment 1' }), {
      target: { value: 'first\nsecond' },
    })

    expect(onChange).toHaveBeenCalledWith([
      { type: 'text', text: 'first' },
      { type: 'hardBreak' },
      { type: 'text', text: 'second' },
    ])
  })
})
