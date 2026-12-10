'use client'

import { Button } from '@/shared/ui/core/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import { Textarea } from '@/shared/ui/core/textarea'
import {
  type LearningQuestion,
  documentFromText,
  textFromDocument,
} from '../model/learning-content'
import { QUESTION_KIND } from '../model/learning-question-constants'
import type { RequestLearningConfirmation } from '../model/use-learning-confirmation'
import { MultipleChoiceQuestionFields } from './learning-question-editor-fields/multiple-choice-question-fields'
import { SingleChoiceQuestionFields } from './learning-question-editor-fields/single-choice-question-fields'
import { TextQuestionFields } from './learning-question-editor-fields/text-question-fields'

export function LearningQuestionEditor({
  question,
  index,
  count,
  canDuplicate,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
  requestConfirmation,
}: {
  question: LearningQuestion
  index: number
  count: number
  canDuplicate: boolean
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
  onMove: (to: number) => void
  onDuplicate: () => void
  onRemove: () => void
  requestConfirmation: RequestLearningConfirmation
}) {
  const hasTypeSpecificContent = () =>
    question.kind === QUESTION_KIND.TEXT
      ? question.solution.acceptedAnswers.some((answer) => answer.length > 0)
      : question.kind === QUESTION_KIND.MULTIPLE_CHOICE
        ? question.solution.correctOptionIds.length > 0 ||
          question.configuration.options.some((option) =>
            textFromDocument(option.label)
          )
        : question.solution.correctOptionId !== null ||
          question.options.some((option) => textFromDocument(option.label))

  const hasRemovableContent = () => {
    if (
      textFromDocument(question.prompt) ||
      textFromDocument(question.explanation)
    )
      return true
    return hasTypeSpecificContent()
  }
  const remove = () => {
    if (!hasRemovableContent()) {
      onRemove()
      return
    }
    requestConfirmation({
      action: 'remove-question',
      title: 'Remove question',
      description:
        'Delete this question, its answer and type-specific content?',
      onConfirm: onRemove,
    })
  }
  const changeType = (kind: string) => {
    if (
      kind !== QUESTION_KIND.SINGLE_CHOICE &&
      kind !== QUESTION_KIND.MULTIPLE_CHOICE &&
      kind !== QUESTION_KIND.TEXT
    )
      return
    if (kind === question.kind) return
    const replace = () =>
      onChange((current): LearningQuestion => {
        if (kind === QUESTION_KIND.TEXT)
          return {
            questionId: current.questionId,
            kind: QUESTION_KIND.TEXT,
            prompt: current.prompt,
            configuration: {},
            solution: { acceptedAnswers: [''] },
            explanation: current.explanation,
          }
        if (kind === QUESTION_KIND.MULTIPLE_CHOICE)
          return {
            questionId: current.questionId,
            kind: QUESTION_KIND.MULTIPLE_CHOICE,
            prompt: current.prompt,
            configuration: {
              options: [
                {
                  optionId: crypto.randomUUID(),
                  label: documentFromText(''),
                },
                {
                  optionId: crypto.randomUUID(),
                  label: documentFromText(''),
                },
              ],
            },
            solution: { correctOptionIds: [] },
            explanation: current.explanation,
          }
        return {
          questionId: current.questionId,
          kind: QUESTION_KIND.SINGLE_CHOICE,
          prompt: current.prompt,
          options: [
            { optionId: crypto.randomUUID(), label: documentFromText('') },
            { optionId: crypto.randomUUID(), label: documentFromText('') },
          ],
          solution: { correctOptionId: null },
          explanation: current.explanation,
        }
      })
    if (!hasTypeSpecificContent()) {
      replace()
      return
    }
    requestConfirmation({
      action: 'change-question-type',
      title: 'Change question type',
      description:
        'Changing the type clears this question’s answer options, correct answers or accepted answers. The prompt and explanation will be kept.',
      onConfirm: replace,
    })
  }
  const common = (
    <>
      <label className='block space-y-1.5 text-sm font-medium'>
        Question prompt
        <Textarea
          value={textFromDocument(question.prompt)}
          onChange={(event) =>
            onChange((current) => ({
              ...current,
              prompt: documentFromText(event.target.value),
            }))
          }
          rows={2}
        />
      </label>
      <label className='block space-y-1.5 text-sm font-medium'>
        Explanation after submission
        <Textarea
          value={textFromDocument(question.explanation)}
          onChange={(event) =>
            onChange((current) => ({
              ...current,
              explanation: documentFromText(event.target.value),
            }))
          }
          rows={2}
        />
      </label>
    </>
  )

  return (
    <article className='bg-muted/30 space-y-4 rounded-lg p-4'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex flex-wrap items-center gap-3'>
          <h3 className='font-semibold'>Question {index + 1}</h3>
          <Select value={question.kind} onValueChange={changeType}>
            <SelectTrigger aria-label={`Question ${index + 1} type`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={QUESTION_KIND.SINGLE_CHOICE}>
                Single choice
              </SelectItem>
              <SelectItem value={QUESTION_KIND.MULTIPLE_CHOICE}>
                Multiple choice
              </SelectItem>
              <SelectItem value={QUESTION_KIND.TEXT}>Text answer</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className='flex flex-wrap gap-2'>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
          >
            Move up
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={index === count - 1}
            onClick={() => onMove(index + 1)}
          >
            Move down
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={!canDuplicate}
            onClick={onDuplicate}
          >
            Duplicate
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            onClick={() => void remove()}
          >
            Remove
          </Button>
        </div>
      </div>
      {common}
      {question.kind === QUESTION_KIND.SINGLE_CHOICE ? (
        <SingleChoiceQuestionFields
          question={question}
          questionNumber={index + 1}
          onChange={onChange}
        />
      ) : question.kind === QUESTION_KIND.MULTIPLE_CHOICE ? (
        <MultipleChoiceQuestionFields
          question={question}
          questionNumber={index + 1}
          onChange={onChange}
        />
      ) : (
        <TextQuestionFields question={question} onChange={onChange} />
      )}
    </article>
  )
}
