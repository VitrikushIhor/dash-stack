import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  type LearningQuestion,
  createEmptyGapsQuestion,
  gapIdsFromDocument,
  parseGapPrompt,
  renderGapPrompt,
} from '../../model/learning-content'
import {
  createSelectGapQuestion,
  createTextGapQuestion,
} from '../../model/learning-gaps.test-fixtures'
import {
  GAP_MODE,
  INLINE_MARK,
  QUESTION_KIND,
} from '../../model/learning-question-constants'
import { GapsQuestionFields } from './gaps-question-fields'

describe('GapsQuestionFields', () => {
  it('should_apply_formatting_to_selected_select_gap_option_text', () => {
    const question = createSelectGapQuestion()
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    render(<GapsQuestionFields question={question} onChange={onChange} />)
    const editor = screen.getByRole('textbox', {
      name: 'Option 1 for gap 1',
    })
    const textNode = editor.firstChild
    if (!textNode) throw new Error('Expected an editable gap option')

    const range = document.createRange()
    range.setStart(textNode, 0)
    range.setEnd(textNode, 4)
    const selection = window.getSelection()
    if (!selection) throw new Error('Expected a browser text selection')
    selection.removeAllRanges()
    selection.addRange(range)
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Bold selected text in option 1 for gap 1',
      })
    )

    const update = onChange.mock.calls[0]?.[0]
    if (!update) throw new Error('Expected the formatted gap option update')
    const changed = update(question)
    if (changed.kind !== QUESTION_KIND.GAPS)
      throw new Error('Expected a GAPS question')
    const gap = changed.configuration.gaps[0]
    if (gap?.mode !== GAP_MODE.SELECT)
      throw new Error('Expected a selectable gap')
    expect(gap.options[0]?.label.content[0]?.content).toEqual([
      { type: 'text', text: 'will', marks: [{ type: INLINE_MARK.BOLD }] },
    ])
  })

  it('should_insert_a_gap_node_with_incomplete_answer_settings', () => {
    const question = createEmptyGapsQuestion()
    const updates: Array<(value: LearningQuestion) => LearningQuestion> = []
    const view = render(
      <GapsQuestionFields
        question={question}
        onChange={(update) => updates.push(update)}
      />
    )
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Question prompt with gaps' }),
      {
        target: { value: 'I will call you.' },
      }
    )
    const updatedPrompt = updates.at(-1)?.(question)
    if (!updatedPrompt || updatedPrompt.kind !== 'GAPS')
      throw new Error('Expected updated GAPS question')
    const beforeInsert = updatedPrompt
    view.rerender(
      <GapsQuestionFields
        question={beforeInsert}
        onChange={(update) => updates.push(update)}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Insert gap' }))
    const insert = updates.at(-1)?.(beforeInsert)
    if (!insert || insert.kind !== 'GAPS')
      throw new Error('Expected GAPS question with inserted gap')
    expect(insert.prompt.content).toEqual([
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'I will call you.' },
          { type: 'gap', gapId: expect.any(String) },
        ],
      },
    ])
    expect(insert.configuration.gaps).toEqual([
      { gapId: expect.any(String), mode: 'TEXT' },
    ])
    expect(insert.solution.gaps).toEqual([
      { gapId: expect.any(String), mode: 'TEXT', acceptedAnswers: [''] },
    ])
  })

  it('should_remove_gap_settings_when_its_prompt_marker_is_deleted', () => {
    const gapQuestion = createTextGapQuestion()
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    render(<GapsQuestionFields question={gapQuestion} onChange={onChange} />)
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Question prompt with gaps' }),
      {
        target: { value: 'I  call.' },
      }
    )
    const update = onChange.mock.calls[0]?.[0]
    if (!update) throw new Error('Expected prompt update')
    expect(update(gapQuestion)).toMatchObject({
      kind: 'GAPS',
      configuration: { gaps: [] },
      solution: { gaps: [] },
      prompt: {
        content: [
          {
            content: [{ type: 'text', text: 'I  call.' }],
          },
        ],
      },
    })
  })

  it('should_preserve_the_correct_option_when_a_gap_option_moves', () => {
    const selectGapQuestion = createSelectGapQuestion()
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    render(
      <GapsQuestionFields question={selectGapQuestion} onChange={onChange} />
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Move gap 1 option 2 up' })
    )
    const update = onChange.mock.calls[0]?.[0]
    if (!update) throw new Error('Expected option reorder')
    const reordered = update(selectGapQuestion)
    if (reordered.kind !== 'GAPS') throw new Error('Expected GAPS question')
    const gap = reordered.configuration.gaps[0]
    expect(
      gap?.mode === 'SELECT' && gap.options.map(({ optionId }) => optionId)
    ).toEqual(['option-2', 'option-1'])
    expect(reordered.solution.gaps[0]).toMatchObject({
      correctOptionId: 'option-2',
    })
  })

  it('should_drop_only_the_gap_whose_marker_was_partially_deleted', () => {
    const base = createTextGapQuestion()
    const question = {
      ...base,
      prompt: parseGapPrompt('I [Gap 1] call [Gap 2].', base.prompt, 'gap-2'),
      configuration: {
        gaps: [
          ...base.configuration.gaps,
          { gapId: 'gap-2', mode: 'TEXT' as const },
        ],
      },
      solution: {
        gaps: [
          ...base.solution.gaps,
          { gapId: 'gap-2', mode: 'TEXT' as const, acceptedAnswers: ['you'] },
        ],
      },
    }
    const updates: Array<(value: LearningQuestion) => LearningQuestion> = []
    render(
      <GapsQuestionFields
        question={question}
        onChange={(update) => updates.push(update)}
      />
    )
    const prompt = screen.getByRole('textbox', {
      name: 'Question prompt with gaps',
    })
    const cursor = 'I [Gap 1'.length

    fireEvent.change(prompt, {
      target: {
        value: 'I [Gap 1 call [Gap 2].',
        selectionStart: cursor,
        selectionEnd: cursor,
      },
    })

    const updated = updates.at(-1)?.(question)
    if (!updated || updated.kind !== 'GAPS')
      throw new Error('Expected updated GAPS question')
    expect(renderGapPrompt(updated.prompt)).toBe('I  call [Gap 1].')
    expect(gapIdsFromDocument(updated.prompt)).toEqual(['gap-2'])
    expect(updated.solution.gaps).toEqual([
      { gapId: 'gap-2', mode: 'TEXT', acceptedAnswers: ['you'] },
    ])
  })
})
