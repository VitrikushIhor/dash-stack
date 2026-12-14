'use client'

import { GAP_MODE } from '@/entities/learning'
import { type GapDefinition, type GapSolution } from './gap-model'
import { SelectGapSolutionFields } from './select-gap-solution-fields'
import { TextGapSolutionFields } from './text-gap-solution-fields'

export function GapSolutionFields({
  gap,
  solution,
  gapNumber,
  onChange,
}: {
  gap: GapDefinition
  solution: GapSolution
  gapNumber: number
  onChange: (gap: GapDefinition, solution: GapSolution) => void
}) {
  if (gap.mode === GAP_MODE.TEXT && solution.mode === GAP_MODE.TEXT)
    return (
      <TextGapSolutionFields
        gapNumber={gapNumber}
        answers={solution.acceptedAnswers}
        onChange={(acceptedAnswers) =>
          onChange(gap, { ...solution, acceptedAnswers })
        }
      />
    )
  if (gap.mode === GAP_MODE.SELECT && solution.mode === GAP_MODE.SELECT)
    return (
      <SelectGapSolutionFields
        gap={gap}
        gapNumber={gapNumber}
        correctOptionId={solution.correctOptionId}
        onChange={onChange}
      />
    )
  return null
}
