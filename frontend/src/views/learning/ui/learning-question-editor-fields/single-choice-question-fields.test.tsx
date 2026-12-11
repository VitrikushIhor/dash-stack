import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  type LearningQuestion,
  createEmptyDraft,
  documentFromText,
} from '../../model/learning-content'
import {
  INLINE_MARK,
  QUESTION_KIND,
} from '../../model/learning-question-constants'
import { SingleChoiceQuestionFields } from './single-choice-question-fields'

describe('SingleChoiceQuestionFields', () => {
  it('should_apply_formatting_to_selected_single_choice_option_text', () => {
    const source = createEmptyDraft().groups[0]?.questions[0]
    if (!source || source.kind !== QUESTION_KIND.SINGLE_CHOICE)
      throw new Error('Expected a single-choice question')
    const question = {
      ...source,
      options: source.options.map((option, index) => ({
        ...option,
        label: documentFromText(index === 0 ? 'cat' : 'dog'),
      })),
    }
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    render(
      <SingleChoiceQuestionFields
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
    if (changed.kind !== QUESTION_KIND.SINGLE_CHOICE)
      throw new Error('Expected a single-choice question')
    expect(changed.options[0]?.label.content[0]?.content).toEqual([
      { type: 'text', text: 'cat', marks: [{ type: INLINE_MARK.BOLD }] },
    ])
  })
})
