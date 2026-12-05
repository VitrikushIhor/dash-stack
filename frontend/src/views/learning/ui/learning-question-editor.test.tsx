import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  type LearningQuestion,
  createEmptyGapsQuestion,
  createEmptyMatchingQuestion,
  createEmptyQuestion,
  createEmptyTextQuestion,
  documentFromText,
  textFromDocument,
} from '../model/learning-content'
import type { RequestLearningConfirmation } from '../model/use-learning-confirmation'
import { LearningQuestionEditor } from './learning-question-editor'

function populatedChoice(): LearningQuestion {
  const question = createEmptyQuestion()
  if (question.kind !== 'SINGLE_CHOICE')
    throw new Error('Expected single choice')
  return {
    ...question,
    prompt: documentFromText('Prompt to preserve'),
    explanation: documentFromText('Explanation to preserve'),
    options: question.options.map((option, index) => ({
      ...option,
      label: documentFromText(index === 0 ? 'Old answer' : 'Distractor'),
    })),
    solution: { correctOptionId: question.options[0]?.optionId ?? null },
  }
}

describe('LearningQuestionEditor', () => {
  it('should_confirm_before_changing_a_populated_question_type_and_preserve_shared_fields', () => {
    const question = populatedChoice()
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    const requestConfirmation = vi.fn<RequestLearningConfirmation>()
    render(
      <LearningQuestionEditor
        question={question}
        index={0}
        count={1}
        canDuplicate
        onChange={onChange}
        onMove={vi.fn()}
        onDuplicate={vi.fn()}
        onRemove={vi.fn()}
        requestConfirmation={requestConfirmation}
      />
    )
    fireEvent.click(screen.getByRole('combobox', { name: 'Question 1 type' }))
    fireEvent.click(screen.getByRole('option', { name: 'Text answer' }))

    expect(onChange).not.toHaveBeenCalled()
    expect(requestConfirmation).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'change-question-type',
        title: 'Change question type',
      })
    )
    const pending = requestConfirmation.mock.calls[0]?.[0]
    if (!pending) throw new Error('Expected confirmation request')
    pending.onConfirm()
    const update = onChange.mock.calls[0]?.[0]
    if (!update) throw new Error('Expected question update')
    const changed = update(question)
    expect(changed).toMatchObject({
      questionId: question.questionId,
      kind: 'TEXT',
      prompt: question.prompt,
      explanation: question.explanation,
      configuration: {},
      solution: { acceptedAnswers: [''] },
    })
  })

  it('should_explain_gap_marker_removal_and_preserve_surrounding_prompt_text', () => {
    const question = {
      ...createEmptyGapsQuestion(),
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
    const requestConfirmation = vi.fn<RequestLearningConfirmation>()
    render(
      <LearningQuestionEditor
        question={question}
        index={0}
        count={1}
        canDuplicate
        onChange={onChange}
        onMove={vi.fn()}
        onDuplicate={vi.fn()}
        onRemove={vi.fn()}
        requestConfirmation={requestConfirmation}
      />
    )
    fireEvent.click(screen.getByRole('combobox', { name: 'Question 1 type' }))
    fireEvent.click(screen.getByRole('option', { name: 'Single choice' }))

    const pending = requestConfirmation.mock.calls[0]?.[0]
    if (!pending) throw new Error('Expected confirmation request')
    expect(pending.description).toContain('removes gap markers')
    pending.onConfirm()
    const update = onChange.mock.calls[0]?.[0]
    if (!update) throw new Error('Expected question update')
    expect(update(question)).toMatchObject({
      kind: 'SINGLE_CHOICE',
      prompt: {
        content: [
          {
            content: [
              { type: 'text', text: 'I ' },
              { type: 'text', text: ' call.' },
            ],
          },
        ],
      },
    })
  })

  it('should_reset_choice_configuration_when_switching_to_multiple_choice_after_confirmation', () => {
    const question = populatedChoice()
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    const requestConfirmation = vi.fn<RequestLearningConfirmation>()
    render(
      <LearningQuestionEditor
        question={question}
        index={0}
        count={1}
        canDuplicate
        onChange={onChange}
        onMove={vi.fn()}
        onDuplicate={vi.fn()}
        onRemove={vi.fn()}
        requestConfirmation={requestConfirmation}
      />
    )
    fireEvent.click(screen.getByRole('combobox', { name: 'Question 1 type' }))
    fireEvent.click(screen.getByRole('option', { name: 'Multiple choice' }))

    expect(onChange).not.toHaveBeenCalled()
    const pending = requestConfirmation.mock.calls[0]?.[0]
    if (!pending) throw new Error('Expected confirmation request')
    pending.onConfirm()
    const update = onChange.mock.calls[0]?.[0]
    if (!update) throw new Error('Expected question update')
    const changed = update(question)
    expect(changed).toMatchObject({
      questionId: question.questionId,
      kind: 'MULTIPLE_CHOICE',
      prompt: question.prompt,
      explanation: question.explanation,
      solution: { correctOptionIds: [] },
    })
    if (changed.kind !== 'MULTIPLE_CHOICE')
      throw new Error('Expected multiple choice question')
    expect(changed.configuration.options).toHaveLength(2)
    expect(
      changed.configuration.options.every(
        (option) => textFromDocument(option.label) === ''
      )
    ).toBe(true)
  })

  it('should_add_and_remove_text_answer_alternatives', () => {
    const textQuestion: LearningQuestion = {
      ...createEmptyTextQuestion(),
      solution: { acceptedAnswers: ['first'] },
    }
    const updates: Array<(value: LearningQuestion) => LearningQuestion> = []
    const view = render(
      <LearningQuestionEditor
        question={textQuestion}
        index={0}
        count={1}
        canDuplicate
        onChange={(update) => updates.push(update)}
        onMove={vi.fn()}
        onDuplicate={vi.fn()}
        onRemove={vi.fn()}
        requestConfirmation={vi.fn<RequestLearningConfirmation>()}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add accepted answer' }))
    const added = updates.at(-1)?.(textQuestion)
    expect(added?.kind === 'TEXT' && added.solution.acceptedAnswers).toEqual([
      'first',
      '',
    ])
    if (!added || added.kind !== 'TEXT')
      throw new Error('Expected TEXT question')
    view.rerender(
      <LearningQuestionEditor
        question={added}
        index={0}
        count={1}
        canDuplicate
        onChange={(update) => updates.push(update)}
        onMove={vi.fn()}
        onDuplicate={vi.fn()}
        onRemove={vi.fn()}
        requestConfirmation={vi.fn<RequestLearningConfirmation>()}
      />
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove accepted answer 2' })
    )
    const removed = updates.at(-1)?.(added)
    expect(
      removed?.kind === 'TEXT' && removed.solution.acceptedAnswers
    ).toEqual(['first'])
  })

  it('should_clear_matching_specific_data_and_preserve_shared_fields_after_confirmation', () => {
    const matching = createEmptyMatchingQuestion()
    const question: LearningQuestion = {
      ...matching,
      prompt: documentFromText('Match these words'),
      explanation: documentFromText('Think about context'),
      configuration: {
        left: matching.configuration.left.map((element, index) => ({
          ...element,
          label: documentFromText(index === 0 ? 'cat' : 'dog'),
        })),
        right: matching.configuration.right.map((element, index) => ({
          ...element,
          label: documentFromText(index === 0 ? 'кіт' : 'собака'),
        })),
      },
      solution: {
        pairs: [
          {
            leftId: matching.configuration.left[0]!.elementId,
            rightId: matching.configuration.right[0]!.elementId,
          },
        ],
      },
    }
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    const requestConfirmation = vi.fn<RequestLearningConfirmation>()
    render(
      <LearningQuestionEditor
        question={question}
        index={0}
        count={1}
        canDuplicate
        onChange={onChange}
        onMove={vi.fn()}
        onDuplicate={vi.fn()}
        onRemove={vi.fn()}
        requestConfirmation={requestConfirmation}
      />
    )
    fireEvent.click(screen.getByRole('combobox', { name: 'Question 1 type' }))
    fireEvent.click(screen.getByRole('option', { name: 'Text answer' }))

    const pending = requestConfirmation.mock.calls[0]?.[0]
    if (!pending) throw new Error('Expected confirmation request')
    pending.onConfirm()
    const update = onChange.mock.calls[0]?.[0]
    if (!update) throw new Error('Expected question update')
    expect(update(question)).toMatchObject({
      questionId: question.questionId,
      kind: 'TEXT',
      prompt: question.prompt,
      explanation: question.explanation,
      configuration: {},
      solution: { acceptedAnswers: [''] },
    })
  })

  it('should_not_confirm_a_type_change_when_only_shared_prompt_text_is_populated', () => {
    const question = populatedChoice()
    if (question.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected single choice')
    const promptOnly: LearningQuestion = {
      ...question,
      explanation: documentFromText(''),
      options: question.options.map((option) => ({
        ...option,
        label: documentFromText(''),
      })),
      solution: { correctOptionId: null },
    }
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    const requestConfirmation = vi.fn<RequestLearningConfirmation>()
    render(
      <LearningQuestionEditor
        question={promptOnly}
        index={0}
        count={1}
        canDuplicate
        onChange={onChange}
        onMove={vi.fn()}
        onDuplicate={vi.fn()}
        onRemove={vi.fn()}
        requestConfirmation={requestConfirmation}
      />
    )
    fireEvent.click(screen.getByRole('combobox', { name: 'Question 1 type' }))
    fireEvent.click(screen.getByRole('option', { name: 'Text answer' }))
    expect(requestConfirmation).not.toHaveBeenCalled()
    const changed = onChange.mock.calls[0]?.[0](promptOnly)
    expect(changed).toMatchObject({
      kind: 'TEXT',
      prompt: promptOnly.prompt,
      explanation: promptOnly.explanation,
    })
  })

  it('should_confirm_type_change_when_only_the_correct_option_is_selected', () => {
    const question = populatedChoice()
    if (question.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected single choice')
    const selectionOnly: LearningQuestion = {
      ...question,
      prompt: documentFromText(''),
      explanation: documentFromText(''),
      options: question.options.map((option) => ({
        ...option,
        label: documentFromText(''),
      })),
      solution: { correctOptionId: question.options[0]?.optionId ?? null },
    }
    const requestConfirmation = vi.fn<RequestLearningConfirmation>()
    render(
      <LearningQuestionEditor
        question={selectionOnly}
        index={0}
        count={1}
        canDuplicate
        onChange={vi.fn()}
        onMove={vi.fn()}
        onDuplicate={vi.fn()}
        onRemove={vi.fn()}
        requestConfirmation={requestConfirmation}
      />
    )
    fireEvent.click(screen.getByRole('combobox', { name: 'Question 1 type' }))
    fireEvent.click(screen.getByRole('option', { name: 'Text answer' }))
    expect(requestConfirmation).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'change-question-type' })
    )
  })

  it('should_disable_adding_more_than_20_accepted_alternatives', () => {
    const question = populatedChoice()
    if (question.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected single choice')
    const textQuestion: LearningQuestion = {
      ...question,
      kind: 'TEXT',
      configuration: {},
      solution: {
        acceptedAnswers: Array.from(
          { length: 20 },
          (_, index) => `answer ${index}`
        ),
      },
    }
    render(
      <LearningQuestionEditor
        question={textQuestion}
        index={0}
        count={1}
        canDuplicate
        onChange={vi.fn()}
        onMove={vi.fn()}
        onDuplicate={vi.fn()}
        onRemove={vi.fn()}
        requestConfirmation={vi.fn<RequestLearningConfirmation>()}
      />
    )
    expect(
      screen.getByRole('button', { name: 'Add accepted answer' })
    ).toBeDisabled()
  })

  it('should_show_actionable_feedback_for_oversized_or_unpersistable_text', () => {
    function EditorHarness() {
      const initial = populatedChoice()
      if (initial.kind !== 'SINGLE_CHOICE')
        throw new Error('Expected single choice')
      const [question, setQuestion] = useState<LearningQuestion>({
        ...initial,
        kind: 'TEXT',
        configuration: {},
        solution: { acceptedAnswers: ['valid'] },
      })
      return (
        <LearningQuestionEditor
          question={question}
          index={0}
          count={1}
          canDuplicate
          onChange={(update) => setQuestion(update)}
          onMove={vi.fn()}
          onDuplicate={vi.fn()}
          onRemove={vi.fn()}
          requestConfirmation={vi.fn<RequestLearningConfirmation>()}
        />
      )
    }
    render(<EditorHarness />)
    const answer = screen.getByRole('textbox', { name: 'Accepted answer 1' })
    fireEvent.change(answer, { target: { value: '😀'.repeat(501) } })
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Accepted answers are limited to 500 characters.'
    )
    fireEvent.change(answer, { target: { value: '\u0000' } })
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Remove unsupported NUL or invalid Unicode characters.'
    )
  })
})
