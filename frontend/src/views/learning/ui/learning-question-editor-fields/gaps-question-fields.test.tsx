import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  type LearningQuestion,
  createEmptyGapsQuestion,
  documentFromText,
} from '../../model/learning-content'
import { GapsQuestionFields } from './gaps-question-fields'

describe('GapsQuestionFields', () => {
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
    const question = createEmptyGapsQuestion()
    const gapQuestion = {
      ...question,
      prompt: {
        schemaVersion: 1 as const,
        type: 'doc' as const,
        content: [
          {
            type: 'paragraph' as const,
            content: [
              { type: 'text' as const, text: 'I ' },
              { type: 'gap' as const, gapId: 'gap-1' },
              { type: 'text' as const, text: ' call.' },
            ],
          },
        ],
      },
      configuration: { gaps: [{ gapId: 'gap-1', mode: 'TEXT' as const }] },
      solution: {
        gaps: [
          { gapId: 'gap-1', mode: 'TEXT' as const, acceptedAnswers: ['will'] },
        ],
      },
    }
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
    const question = createEmptyGapsQuestion()
    const selectGapQuestion = {
      ...question,
      prompt: {
        schemaVersion: 1 as const,
        type: 'doc' as const,
        content: [
          {
            type: 'paragraph' as const,
            content: [{ type: 'gap' as const, gapId: 'gap-1' }],
          },
        ],
      },
      configuration: {
        gaps: [
          {
            gapId: 'gap-1',
            mode: 'SELECT' as const,
            options: [
              { optionId: 'opt-a', label: documentFromText('will') },
              { optionId: 'opt-b', label: documentFromText('would') },
            ],
          },
        ],
      },
      solution: {
        gaps: [
          { gapId: 'gap-1', mode: 'SELECT' as const, correctOptionId: 'opt-b' },
        ],
      },
    }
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
    ).toEqual(['opt-b', 'opt-a'])
    expect(reordered.solution.gaps[0]).toMatchObject({
      correctOptionId: 'opt-b',
    })
  })
})
