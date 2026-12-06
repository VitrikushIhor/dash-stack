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
    const { rerender } = render(
      <LearningMaterialInlineEditor nodes={[]} onChange={onChange} />
    )
    const emptyTextarea = screen.getByRole('textbox', {
      name: 'Text segment 1',
    })

    fireEvent.change(emptyTextarea, {
      target: { value: 'first\nsecond' },
    })

    const changed = [
      { type: 'text', text: 'first' },
      { type: 'hardBreak' },
      { type: 'text', text: 'second' },
    ] as const
    expect(onChange).toHaveBeenCalledWith(changed)
    rerender(
      <LearningMaterialInlineEditor nodes={[...changed]} onChange={onChange} />
    )
    const secondLine = screen.getByRole<HTMLTextAreaElement>('textbox', {
      name: 'Text segment 3',
    })
    expect(document.activeElement).toBe(secondLine)
    expect(secondLine.selectionStart).toBe(6)
    expect(secondLine.selectionEnd).toBe(6)
  })

  it('should_keep_the_focused_textarea_when_typing_the_first_character', () => {
    const onChange = vi.fn<(nodes: LearningMaterialInlineNode[]) => void>()
    const { rerender } = render(
      <LearningMaterialInlineEditor nodes={[]} onChange={onChange} />
    )
    const textarea = screen.getByRole('textbox', { name: 'Text segment 1' })
    textarea.focus()
    fireEvent.change(textarea, { target: { value: 'typed' } })

    const changed = onChange.mock.calls[0]?.[0]
    expect(changed).toBeDefined()
    if (!changed) throw new Error('The text change callback was not called')
    rerender(
      <LearningMaterialInlineEditor nodes={changed} onChange={onChange} />
    )

    expect(document.activeElement).toBe(textarea)
  })

  it('should_restore_the_cursor_to_its_line_after_preserving_a_line_break', () => {
    const onChange = vi.fn<(nodes: LearningMaterialInlineNode[]) => void>()
    const initialNodes: LearningMaterialInlineNode[] = [
      { type: 'text', text: 'before' },
    ]
    const { rerender } = render(
      <LearningMaterialInlineEditor nodes={initialNodes} onChange={onChange} />
    )
    const textarea = screen.getByRole('textbox', { name: 'Text segment 1' })
    fireEvent.change(textarea, {
      target: {
        value: 'first\nsecond!',
        selectionStart: 12,
        selectionEnd: 12,
      },
    })

    const changed = onChange.mock.calls[0]?.[0]
    expect(changed).toBeDefined()
    if (!changed) throw new Error('The text change callback was not called')
    rerender(
      <LearningMaterialInlineEditor nodes={changed} onChange={onChange} />
    )

    const cursorTextarea = screen.getByRole<HTMLTextAreaElement>('textbox', {
      name: 'Text segment 3',
    })
    expect(document.activeElement).toBe(cursorTextarea)
    expect(cursorTextarea.selectionStart).toBe(6)
    expect(cursorTextarea.selectionEnd).toBe(6)
  })
})
