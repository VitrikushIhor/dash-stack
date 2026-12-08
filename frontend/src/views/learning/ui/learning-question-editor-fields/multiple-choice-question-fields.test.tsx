import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  type LearningQuestion,
  createEmptyMultipleChoiceQuestion,
} from '../../model/learning-content'
import { MultipleChoiceQuestionFields } from './multiple-choice-question-fields'

describe('MultipleChoiceQuestionFields', () => {
  it('should_manage_options_and_their_correct_answer_keys_together', () => {
    function EditorHarness() {
      const [question, setQuestion] = useState<LearningQuestion>(
        createEmptyMultipleChoiceQuestion()
      )
      if (question.kind !== 'MULTIPLE_CHOICE')
        throw new Error('Expected multiple choice question')
      return (
        <MultipleChoiceQuestionFields
          question={question}
          questionNumber={1}
          onChange={(update) => setQuestion(update(question))}
        />
      )
    }

    render(<EditorHarness />)
    const firstKey = screen.getByRole('checkbox', {
      name: 'Correct answer option 1 for question 1',
    })
    const secondKey = screen.getByRole('checkbox', {
      name: 'Correct answer option 2 for question 1',
    })
    fireEvent.click(firstKey)
    fireEvent.click(secondKey)
    expect(firstKey).toHaveAttribute('aria-checked', 'true')
    expect(secondKey).toHaveAttribute('aria-checked', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Add option' }))
    expect(
      screen.getByRole('textbox', { name: 'Option 3' })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove option 1' }))

    expect(
      screen.queryByRole('textbox', { name: 'Option 3' })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('checkbox', {
        name: 'Correct answer option 1 for question 1',
      })
    ).toHaveAttribute('aria-checked', 'true')
    expect(
      screen.getByRole('checkbox', {
        name: 'Correct answer option 2 for question 1',
      })
    ).toHaveAttribute('aria-checked', 'false')
  })
})
