import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  type LearningMatchingQuestion,
  type LearningQuestion,
  documentFromText,
} from '../model/learning-content'
import { LearningMatchingQuestionFields } from './learning-matching-question-fields'

function MatchingEditorHarness() {
  const [question, setQuestion] = useState<LearningMatchingQuestion>({
    questionId: 'matching-1',
    kind: 'MATCHING',
    prompt: documentFromText('Match each word.'),
    configuration: {
      left: [
        { elementId: 'left-1', label: documentFromText('one') },
        { elementId: 'left-2', label: documentFromText('two') },
      ],
      right: [
        { elementId: 'right-1', label: documentFromText('uno') },
        { elementId: 'right-2', label: documentFromText('dos') },
      ],
    },
    solution: { pairs: [] },
    explanation: documentFromText(''),
  })
  const onChange = (
    update: (question: LearningQuestion) => LearningQuestion
  ) => {
    const updated = update(question)
    if (updated.kind === 'MATCHING') setQuestion(updated)
  }

  return (
    <LearningMatchingQuestionFields question={question} onChange={onChange} />
  )
}

describe('LearningMatchingQuestionFields', () => {
  it('should_keep_matching_pairs_one_to_one_when_selecting_answers', () => {
    render(<MatchingEditorHarness />)

    const firstMatch = screen.getByRole('combobox', {
      name: 'Match left item 1',
    })
    const secondMatch = screen.getByRole('combobox', {
      name: 'Match left item 2',
    })
    fireEvent.change(firstMatch, { target: { value: 'right-2' } })
    fireEvent.change(secondMatch, { target: { value: 'right-1' } })

    expect(firstMatch).toHaveValue('right-2')
    expect(secondMatch).toHaveValue('right-1')
    expect(
      within(secondMatch).getByRole('option', { name: 'Right item 2: dos' })
    ).toBeDisabled()
  })

  it('should_remove_pairs_when_a_matching_element_is_removed', () => {
    render(<MatchingEditorHarness />)

    fireEvent.change(
      screen.getByRole('combobox', { name: 'Match left item 1' }),
      { target: { value: 'right-1' } }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Remove left item 1' }))

    expect(
      screen.getByRole('combobox', { name: 'Match left item 1' })
    ).toHaveValue('')
  })

  it('should_keep_pairs_attached_to_stable_ids_when_reordering_items', () => {
    render(<MatchingEditorHarness />)

    fireEvent.change(
      screen.getByRole('combobox', { name: 'Match left item 1' }),
      { target: { value: 'right-2' } }
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Move left item 1 down' })
    )

    expect(screen.getByRole('textbox', { name: 'Left item 1' })).toHaveValue(
      'two'
    )
    expect(
      screen.getByRole('combobox', { name: 'Match left item 2' })
    ).toHaveValue('right-2')
  })
})
