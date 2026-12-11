'use client'

import { Button } from '@/shared/ui/core/button'
import { Checkbox } from '@/shared/ui/core/checkbox'
import { Input } from '@/shared/ui/core/input'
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
          className='flex flex-wrap items-center gap-3'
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
          <Input
            className='min-w-40 flex-1'
            aria-label={`Option ${optionIndex + 1}`}
            value={textFromDocument(option.label)}
            onChange={(event) =>
              updateOptions((options) =>
                options.map((candidate) =>
                  candidate.optionId === option.optionId
                    ? {
                        ...candidate,
                        label: documentFromText(event.target.value),
                      }
                    : candidate
                )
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
              updateOptions((options) =>
                moveLearningItem(options, optionIndex, optionIndex - 1)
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
              updateOptions((options) =>
                moveLearningItem(options, optionIndex, optionIndex + 1)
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
              updateQuestion((current) =>
                removeLearningOption(current, option.optionId)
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
        Add option
      </Button>
    </fieldset>
  )
}
