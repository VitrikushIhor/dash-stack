import { render } from '@testing-library/react'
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
import { applyBoldToLeadingText } from './label-editor-test-utils'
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
    applyBoldToLeadingText('Option 1', 'cat')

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
