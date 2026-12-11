import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  type LearningQuestion,
  createEmptyMultipleChoiceQuestion,
  documentFromText,
} from '../../model/learning-content'
import {
  INLINE_MARK,
  QUESTION_KIND,
} from '../../model/learning-question-constants'
import { MultipleChoiceQuestionFields } from './multiple-choice-question-fields'

describe('MultipleChoiceQuestionFields', () => {
  it('should_apply_formatting_to_selected_multiple_choice_option_text', () => {
    const emptyQuestion = createEmptyMultipleChoiceQuestion()
    if (emptyQuestion.kind !== QUESTION_KIND.MULTIPLE_CHOICE)
      throw new Error('Expected a multiple-choice question')
    const question = {
      ...emptyQuestion,
      configuration: {
        options: emptyQuestion.configuration.options.map((option, index) => ({
          ...option,
          label: documentFromText(index === 0 ? 'cat' : 'dog'),
        })),
      },
    }
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    render(
      <MultipleChoiceQuestionFields
        question={question}
        questionNumber={1}
        onChange={onChange}
      />
    )
    const editor = screen.getByRole('textbox', { name: 'Option 1' })
    const textNode = editor.firstChild
    if (!textNode) throw new Error('Expected an editable option label')

    const range = document.createRange()
    range.setStart(textNode, 0)
    range.setEnd(textNode, 3)
    const selection = window.getSelection()
    if (!selection) throw new Error('Expected a browser text selection')
    selection.removeAllRanges()
    selection.addRange(range)
    fireEvent.click(
      screen.getByRole('button', { name: 'Bold selected text in option 1' })
    )

    const update = onChange.mock.calls[0]?.[0]
    if (!update) throw new Error('Expected the formatted option update')
    const changed = update(question)
    if (changed.kind !== QUESTION_KIND.MULTIPLE_CHOICE)
      throw new Error('Expected a multiple-choice question')
    expect(changed.configuration.options[0]?.label.content[0]?.content).toEqual(
      [{ type: 'text', text: 'cat', marks: [{ type: INLINE_MARK.BOLD }] }]
    )
  })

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
