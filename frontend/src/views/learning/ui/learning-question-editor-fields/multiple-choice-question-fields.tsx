'use client'

import { Button } from '@/shared/ui/core/button'
import { Checkbox } from '@/shared/ui/core/checkbox'
import { Input } from '@/shared/ui/core/input'
import {
  type LearningQuestion,
  documentFromText,
  textFromDocument,
} from '../../model/learning-content'
import { removeLearningOption } from '../../model/learning-question-editing'
import { moveLearningItem } from '../../model/move-learning-item'

type MultipleChoiceQuestion = Extract<
  LearningQuestion,
  { kind: 'MULTIPLE_CHOICE' }
>

export function MultipleChoiceQuestionFields({
  question,
  questionNumber,
  onChange,
}: {
  question: MultipleChoiceQuestion
  questionNumber: number
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
}) {
  return (
    <fieldset className='space-y-3'>
      <legend className='text-sm font-medium'>
        Answer options. Select every correct answer.
      </legend>
      {question.configuration.options.map((option, optionIndex) => (
        <div
          key={option.optionId}
          className='flex flex-wrap items-center gap-3'
        >
          <Checkbox
            checked={question.solution.correctOptionIds.includes(
              option.optionId
            )}
            aria-label={`Correct answer option ${optionIndex + 1} for question ${questionNumber}`}
            onCheckedChange={(checked) =>
              onChange((current) => {
                if (current.kind !== 'MULTIPLE_CHOICE') return current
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
          <Input
            className='min-w-40 flex-1'
            aria-label={`Option ${optionIndex + 1}`}
            value={textFromDocument(option.label)}
            onChange={(event) =>
              onChange((current) =>
                current.kind === 'MULTIPLE_CHOICE'
                  ? {
                      ...current,
                      configuration: {
                        options: current.configuration.options.map(
                          (candidate) =>
                            candidate.optionId === option.optionId
                              ? {
                                  ...candidate,
                                  label: documentFromText(event.target.value),
                                }
                              : candidate
                        ),
                      },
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
                current.kind === 'MULTIPLE_CHOICE'
                  ? {
                      ...current,
                      configuration: {
                        options: moveLearningItem(
                          current.configuration.options,
                          optionIndex,
                          optionIndex - 1
                        ),
                      },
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
            disabled={optionIndex === question.configuration.options.length - 1}
            onClick={() =>
              onChange((current) =>
                current.kind === 'MULTIPLE_CHOICE'
                  ? {
                      ...current,
                      configuration: {
                        options: moveLearningItem(
                          current.configuration.options,
                          optionIndex,
                          optionIndex + 1
                        ),
                      },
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
                current.kind === 'MULTIPLE_CHOICE'
                  ? removeLearningOption(current, option.optionId)
                  : current
              )
            }
          >
            Remove
          </Button>
        </div>
      ))}
      <Button
        type='button'
        size='sm'
        variant='outline'
        disabled={question.configuration.options.length >= 10}
        onClick={() =>
          onChange((current) =>
            current.kind === 'MULTIPLE_CHOICE'
              ? {
                  ...current,
                  configuration: {
                    options: [
                      ...current.configuration.options,
                      {
                        optionId: crypto.randomUUID(),
                        label: documentFromText(''),
                      },
                    ],
                  },
                }
              : current
          )
        }
      >
        Add option
      </Button>
    </fieldset>
  )
}
