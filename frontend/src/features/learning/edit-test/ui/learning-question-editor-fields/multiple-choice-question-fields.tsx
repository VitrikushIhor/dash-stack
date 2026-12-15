'use client'

import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/core/button'
import { Checkbox } from '@/shared/ui/core/checkbox'
import {
  CHOICE_OPTION_LIMITS,
  type LearningQuestion,
  QUESTION_KIND,
  documentFromText,
  moveLearningItem,
  removeLearningOption,
} from '@/entities/learning'
import { LearningLabelEditor } from './learning-label-editor'

type MultipleChoiceQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.MULTIPLE_CHOICE }
>
type MultipleChoiceOption =
  MultipleChoiceQuestion['configuration']['options'][number]

export function MultipleChoiceQuestionFields({
  question,
  questionNumber,
  onChange,
}: {
  question: MultipleChoiceQuestion
  questionNumber: number
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
}) {
  // Updates run against the latest editor state, which may already hold another question kind.
  const updateQuestion = (
    update: (current: MultipleChoiceQuestion) => LearningQuestion
  ) =>
    onChange((current) =>
      current.kind === QUESTION_KIND.MULTIPLE_CHOICE ? update(current) : current
    )

  const updateOptions = (
    update: (options: readonly MultipleChoiceOption[]) => MultipleChoiceOption[]
  ) =>
    updateQuestion((current) => ({
      ...current,
      configuration: { options: update(current.configuration.options) },
    }))

  return (
    <fieldset className='space-y-3'>
      <legend className='text-sm font-medium'>
        Answer options. Select every correct answer.
      </legend>
      {question.configuration.options.map((option, optionIndex) => (
        <div
          key={option.optionId}
          className={cn(
            'flex flex-wrap items-center gap-3 rounded-md border p-2',
            question.solution.correctOptionIds.includes(option.optionId) &&
              'border-success bg-success/10'
          )}
        >
          <Checkbox
            checked={question.solution.correctOptionIds.includes(
              option.optionId
            )}
            aria-label={`Correct answer option ${optionIndex + 1} for question ${questionNumber}`}
            onCheckedChange={(checked) =>
              updateQuestion((current) => {
                const selected = new Set(current.solution.correctOptionIds)
                if (checked === true) selected.add(option.optionId)
                else selected.delete(option.optionId)
                return {
                  ...current,
                  solution: { correctOptionIds: [...selected] },
                }
              })
            }
          />
          <LearningLabelEditor
            ariaLabel={`Option ${optionIndex + 1}`}
            label={option.label}
            onChange={(label) =>
              updateOptions((options) =>
                options.map((candidate) =>
                  candidate.optionId === option.optionId
                    ? { ...candidate, label }
                    : candidate
                )
              )
            }
          />
          <Button
            className='size-8 p-0'
            type='button'
            size='sm'
            variant='outline'
            aria-label={`Move option ${optionIndex + 1} up`}
            disabled={optionIndex === 0}
            onClick={() =>
              updateOptions((options) =>
                moveLearningItem(options, optionIndex, optionIndex - 1)
              )
            }
          >
            <ArrowUp className='size-4' aria-hidden='true' />
          </Button>
          <Button
            className='size-8 p-0'
            type='button'
            size='sm'
            variant='outline'
            aria-label={`Move option ${optionIndex + 1} down`}
            disabled={optionIndex === question.configuration.options.length - 1}
            onClick={() =>
              updateOptions((options) =>
                moveLearningItem(options, optionIndex, optionIndex + 1)
              )
            }
          >
            <ArrowDown className='size-4' aria-hidden='true' />
          </Button>
          <Button
            className='border-destructive/40 text-destructive hover:text-destructive size-8 p-0'
            type='button'
            size='sm'
            variant='outline'
            aria-label={`Remove option ${optionIndex + 1}`}
            onClick={() =>
              updateQuestion((current) =>
                removeLearningOption(current, option.optionId)
              )
            }
          >
            <X className='size-4' aria-hidden='true' />
          </Button>
        </div>
      ))}
      <Button
        className='border-dashed'
        type='button'
        size='sm'
        variant='outline'
        disabled={
          question.configuration.options.length >= CHOICE_OPTION_LIMITS.MAX
        }
        onClick={() =>
          updateOptions((options) => [
            ...options,
            { optionId: crypto.randomUUID(), label: documentFromText('') },
          ])
        }
      >
        <Plus className='size-4' aria-hidden='true' />
        Add option
      </Button>
      <p className='text-muted-foreground text-xs'>
        {CHOICE_OPTION_LIMITS.MIN}–{CHOICE_OPTION_LIMITS.MAX} options.
      </p>
    </fieldset>
  )
}
