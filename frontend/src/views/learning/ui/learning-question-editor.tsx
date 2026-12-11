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
import {
  convertQuestionKind,
  hasTypeSpecificContent,
  isQuestionKind,
} from '../model/learning-question-editing'
import type { RequestLearningConfirmation } from '../model/use-learning-confirmation'
import { GapsQuestionFields } from './learning-question-editor-fields/gaps-question-fields'
import { MatchingQuestionFields } from './learning-question-editor-fields/matching-question-fields'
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
  const hasRemovableContent = () => {
    if (
      textFromDocument(question.prompt) ||
      textFromDocument(question.explanation)
    )
      return true
    return hasTypeSpecificContent(question)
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
    if (!isQuestionKind(kind) || kind === question.kind) return
    const replace = () =>
      onChange((current) => convertQuestionKind(current, kind))
    if (!hasTypeSpecificContent(question)) {
      replace()
      return
    }
    requestConfirmation({
      action: 'change-question-type',
      title: 'Change question type',
      description:
        question.kind === QUESTION_KIND.GAPS
          ? 'Changing the type removes gap markers and gap answer settings. The surrounding prompt text and explanation will be kept.'
          : 'Changing the type clears this question’s answer options, correct answers or accepted answers. The prompt and explanation will be kept.',
      onConfirm: replace,
    })
  }
  const common = (
    <>
      {question.kind !== QUESTION_KIND.GAPS && (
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
      )}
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
              <SelectItem value={QUESTION_KIND.GAPS}>
                Fill in the gaps
              </SelectItem>
              <SelectItem value={QUESTION_KIND.MATCHING}>
                Matching pairs
              </SelectItem>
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
      <QuestionFields
        question={question}
        questionNumber={index + 1}
        onChange={onChange}
      />
    </article>
  )
}

function QuestionFields({
  question,
  questionNumber,
  onChange,
}: {
  question: LearningQuestion
  questionNumber: number
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
}) {
  switch (question.kind) {
    case QUESTION_KIND.SINGLE_CHOICE:
      return (
        <SingleChoiceQuestionFields
          question={question}
          questionNumber={questionNumber}
          onChange={onChange}
        />
      )
    case QUESTION_KIND.MULTIPLE_CHOICE:
      return (
        <MultipleChoiceQuestionFields
          question={question}
          questionNumber={questionNumber}
          onChange={onChange}
        />
      )
    case QUESTION_KIND.GAPS:
      return <GapsQuestionFields question={question} onChange={onChange} />
    case QUESTION_KIND.MATCHING:
      return <MatchingQuestionFields question={question} onChange={onChange} />
    case QUESTION_KIND.TEXT:
      return <TextQuestionFields question={question} onChange={onChange} />
  }
}
