'use client'

import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/core/button'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import {
  CHOICE_OPTION_LIMITS,
  type LearningQuestion,
  QUESTION_KIND,
  documentFromText,
  moveLearningItem,
  removeLearningOption,
} from '@/entities/learning'
import { LearningLabelEditor } from './learning-label-editor'

type SingleChoiceQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.SINGLE_CHOICE }
>

export function SingleChoiceQuestionFields({
  question,
  questionNumber,
  onChange,
}: {
  question: SingleChoiceQuestion
  questionNumber: number
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
}) {
  return (
    <>
      <fieldset className='space-y-3'>
        <legend className='text-sm font-medium'>
          Answer options. Select the radio button for the correct answer.
        </legend>
        <RadioGroup
          value={question.solution.correctOptionId ?? ''}
          onValueChange={(optionId) =>
            onChange((current) =>
              current.kind === QUESTION_KIND.SINGLE_CHOICE
                ? { ...current, solution: { correctOptionId: optionId } }
                : current
            )
          }
          aria-label={`Correct answer for question ${questionNumber}`}
        >
          {question.options.map((option, optionIndex) => (
            <div
              key={option.optionId}
              className={cn(
                'flex flex-wrap items-center gap-3 rounded-md border p-2',
                option.optionId === question.solution.correctOptionId &&
                  'border-success bg-success/10'
              )}
            >
              <RadioGroupItem
                value={option.optionId}
                aria-label={`Correct answer option ${optionIndex + 1}`}
              />
              <LearningLabelEditor
                ariaLabel={`Option ${optionIndex + 1}`}
                label={option.label}
                onChange={(label) =>
                  onChange((current) =>
                    current.kind === QUESTION_KIND.SINGLE_CHOICE
                      ? {
                          ...current,
                          options: current.options.map((candidate) =>
                            candidate.optionId === option.optionId
                              ? {
                                  ...candidate,
                                  label,
                                }
                              : candidate
                          ),
                        }
                      : current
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
                  onChange((current) =>
                    current.kind === QUESTION_KIND.SINGLE_CHOICE
                      ? {
                          ...current,
                          options: moveLearningItem(
                            current.options,
                            optionIndex,
                            optionIndex - 1
                          ),
                        }
                      : current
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
                disabled={optionIndex === question.options.length - 1}
                onClick={() =>
                  onChange((current) =>
                    current.kind === QUESTION_KIND.SINGLE_CHOICE
                      ? {
                          ...current,
                          options: moveLearningItem(
                            current.options,
                            optionIndex,
                            optionIndex + 1
                          ),
                        }
                      : current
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
                  onChange((current) =>
                    current.kind === QUESTION_KIND.SINGLE_CHOICE
                      ? removeLearningOption(current, option.optionId)
                      : current
                  )
                }
              >
                <X className='size-4' aria-hidden='true' />
              </Button>
            </div>
          ))}
        </RadioGroup>
      </fieldset>
      <Button
        className='border-dashed'
        type='button'
        size='sm'
        variant='outline'
        disabled={question.options.length >= CHOICE_OPTION_LIMITS.MAX}
        onClick={() =>
          onChange((current) =>
            current.kind === QUESTION_KIND.SINGLE_CHOICE
              ? {
                  ...current,
                  options: [
                    ...current.options,
                    {
                      optionId: crypto.randomUUID(),
                      label: documentFromText(''),
                    },
                  ],
                }
              : current
          )
        }
      >
        <Plus className='size-4' aria-hidden='true' />
        Add option
      </Button>
      <p className='text-muted-foreground text-xs'>
        {CHOICE_OPTION_LIMITS.MIN}–{CHOICE_OPTION_LIMITS.MAX} options.
      </p>
    </>
  )
}
