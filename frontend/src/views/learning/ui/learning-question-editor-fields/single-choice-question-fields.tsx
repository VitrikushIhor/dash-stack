'use client'

import { Button } from '@/shared/ui/core/button'
import { Input } from '@/shared/ui/core/input'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import {
  type LearningQuestion,
  documentFromText,
  textFromDocument,
} from '../../model/learning-content'
import {
  CHOICE_OPTION_LIMITS,
  QUESTION_KIND,
} from '../../model/learning-question-constants'
import { removeLearningOption } from '../../model/learning-question-editing'
import { moveLearningItem } from '../../model/move-learning-item'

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
              className='flex flex-wrap items-center gap-3'
            >
              <RadioGroupItem
                value={option.optionId}
                aria-label={`Correct answer option ${optionIndex + 1}`}
              />
              <Input
                className='min-w-40 flex-1'
                aria-label={`Option ${optionIndex + 1}`}
                value={textFromDocument(option.label)}
                onChange={(event) =>
                  onChange((current) =>
                    current.kind === QUESTION_KIND.SINGLE_CHOICE
                      ? {
                          ...current,
                          options: current.options.map((candidate) =>
                            candidate.optionId === option.optionId
                              ? {
                                  ...candidate,
                                  label: documentFromText(event.target.value),
                                }
                              : candidate
                          ),
                        }
                      : current
                  )
                }
              />
              <Button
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
                Move up
              </Button>
              <Button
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
                Move down
              </Button>
              <Button
                type='button'
                size='sm'
                variant='ghost'
                aria-label={`Remove option ${optionIndex + 1}`}
                onClick={() =>
                  onChange((current) =>
                    current.kind === QUESTION_KIND.SINGLE_CHOICE
                      ? removeLearningOption(current, option.optionId)
                      : current
                  )
                }
              >
                Remove
              </Button>
            </div>
          ))}
        </RadioGroup>
      </fieldset>
      <Button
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
        Add option
      </Button>
    </>
  )
}
