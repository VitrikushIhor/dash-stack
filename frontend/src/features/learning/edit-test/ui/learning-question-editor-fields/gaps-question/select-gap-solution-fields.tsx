'use client'

import { Button } from '@/shared/ui/core/button'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import {
  CHOICE_OPTION_LIMITS,
  GAP_MODE,
  createEmptyOption,
  moveLearningItem,
} from '@/entities/learning'
import { LearningLabelEditor } from '../learning-label-editor'
import {
  type GapDefinition,
  type GapSolution,
  type SelectGap,
} from './gap-model'

export function SelectGapSolutionFields({
  gap,
  gapNumber,
  correctOptionId,
  onChange,
}: {
  gap: SelectGap
  gapNumber: number
  correctOptionId: string | null
  onChange: (gap: GapDefinition, solution: GapSolution) => void
}) {
  const update = (
    options: SelectGap['options'],
    nextCorrectId = correctOptionId
  ) =>
    onChange(
      { ...gap, options },
      {
        gapId: gap.gapId,
        mode: GAP_MODE.SELECT,
        correctOptionId: nextCorrectId,
      }
    )

  return (
    <fieldset className='space-y-2'>
      <legend className='text-muted-foreground text-sm'>
        Options for gap {gapNumber}. Select the correct answer.
      </legend>
      <RadioGroup
        aria-label={`Correct option for gap ${gapNumber}`}
        value={correctOptionId ?? ''}
        onValueChange={(value) => update(gap.options, value)}
      >
        {gap.options.map((option, index) => (
          <div
            key={option.optionId}
            className='flex flex-wrap items-center gap-2'
          >
            <RadioGroupItem
              id={`gap-${gap.gapId}-${option.optionId}`}
              value={option.optionId}
              aria-label={`Correct option ${index + 1} for gap ${gapNumber}`}
            />
            <LearningLabelEditor
              ariaLabel={`Option ${index + 1} for gap ${gapNumber}`}
              label={option.label}
              onChange={(label) =>
                update(
                  gap.options.map((candidate) =>
                    candidate.optionId === option.optionId
                      ? { ...candidate, label }
                      : candidate
                  )
                )
              }
            />
            <Button
              type='button'
              variant='outline'
              size='sm'
              disabled={index === 0}
              aria-label={`Move gap ${gapNumber} option ${index + 1} up`}
              onClick={() =>
                update(moveLearningItem(gap.options, index, index - 1))
              }
            >
              Move up
            </Button>
            <Button
              type='button'
              variant='outline'
              size='sm'
              disabled={index === gap.options.length - 1}
              aria-label={`Move gap ${gapNumber} option ${index + 1} down`}
              onClick={() =>
                update(moveLearningItem(gap.options, index, index + 1))
              }
            >
              Move down
            </Button>
            <Button
              type='button'
              variant='outline'
              size='sm'
              aria-label={`Remove gap ${gapNumber} option ${index + 1}`}
              onClick={() => {
                const options = gap.options.filter(
                  (candidate) => candidate.optionId !== option.optionId
                )
                update(
                  options,
                  correctOptionId === option.optionId ? null : correctOptionId
                )
              }}
            >
              Remove
            </Button>
          </div>
        ))}
      </RadioGroup>
      <Button
        type='button'
        variant='outline'
        disabled={gap.options.length >= CHOICE_OPTION_LIMITS.MAX}
        onClick={() => update([...gap.options, createEmptyOption()])}
      >
        Add option
      </Button>
    </fieldset>
  )
}
