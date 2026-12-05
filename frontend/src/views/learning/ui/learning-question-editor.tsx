'use client'

import { Button } from '@/shared/ui/core/button'
import { Input } from '@/shared/ui/core/input'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import { Textarea } from '@/shared/ui/core/textarea'
import {
  type LearningQuestion,
  documentFromText,
  textFromDocument,
} from '../model/learning-content'
import { removeLearningOption } from '../model/learning-question-editing'
import { moveLearningItem } from '../model/move-learning-item'
import type { RequestLearningConfirmation } from '../model/use-learning-confirmation'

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
  const remove = () => {
    const populated = Boolean(
      textFromDocument(question.prompt) ||
      textFromDocument(question.explanation) ||
      question.options.some((option) => textFromDocument(option.label))
    )
    if (!populated) {
      onRemove()
      return
    }
    requestConfirmation({
      action: 'remove-question',
      title: 'Remove question',
      description:
        'Delete this question, its answer options and correct answer?',
      onConfirm: onRemove,
    })
  }

  return (
    <article className='bg-muted/30 space-y-4 rounded-lg p-4'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h3 className='font-semibold'>Question {index + 1} · Single choice</h3>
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
      <fieldset className='space-y-3'>
        <legend className='text-sm font-medium'>
          Answer options. Select the radio button for the correct answer.
        </legend>
        <RadioGroup
          value={question.solution.correctOptionId ?? ''}
          onValueChange={(optionId) =>
            onChange((current) => ({
              ...current,
              solution: { correctOptionId: optionId },
            }))
          }
          aria-label={`Correct answer for question ${index + 1}`}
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
                  onChange((current) => ({
                    ...current,
                    options: current.options.map((candidate) =>
                      candidate.optionId === option.optionId
                        ? {
                            ...candidate,
                            label: documentFromText(event.target.value),
                          }
                        : candidate
                    ),
                  }))
                }
              />
              <Button
                type='button'
                size='sm'
                variant='outline'
                aria-label={`Move option ${optionIndex + 1} up`}
                disabled={optionIndex === 0}
                onClick={() =>
                  onChange((current) => ({
                    ...current,
                    options: moveLearningItem(
                      current.options,
                      optionIndex,
                      optionIndex - 1
                    ),
                  }))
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
                  onChange((current) => ({
                    ...current,
                    options: moveLearningItem(
                      current.options,
                      optionIndex,
                      optionIndex + 1
                    ),
                  }))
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
                    removeLearningOption(current, option.optionId)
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
        disabled={question.options.length >= 10}
        onClick={() =>
          onChange((current) => ({
            ...current,
            options: [
              ...current.options,
              { optionId: crypto.randomUUID(), label: documentFromText('') },
            ],
          }))
        }
      >
        Add option
      </Button>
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
    </article>
  )
}
