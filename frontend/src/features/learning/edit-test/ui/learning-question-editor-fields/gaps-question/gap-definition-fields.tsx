'use client'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import { GAP_MODE, createEmptyOptions } from '@/entities/learning'
import {
  type GapDefinition,
  type GapSolution,
  emptyGapSolution,
  isGapMode,
} from './gap-model'
import { GapSolutionFields } from './gap-solution-fields'

export function GapDefinitionFields({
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
  const changeMode = (mode: string) => {
    if (!isGapMode(mode) || mode === gap.mode) return
    const nextGap: GapDefinition =
      mode === GAP_MODE.TEXT
        ? { gapId: gap.gapId, mode }
        : { gapId: gap.gapId, mode, options: createEmptyOptions() }
    onChange(nextGap, emptyGapSolution(nextGap))
  }

  return (
    <section className='bg-card space-y-3 rounded-lg border p-4'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <h4 className='font-medium'>Gap {gapNumber}</h4>
        <Select value={gap.mode} onValueChange={changeMode}>
          <SelectTrigger aria-label={`Gap ${gapNumber} answer mode`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={GAP_MODE.TEXT}>Type an answer</SelectItem>
            <SelectItem value={GAP_MODE.SELECT}>Choose an option</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <GapSolutionFields
        gap={gap}
        solution={solution}
        gapNumber={gapNumber}
        onChange={onChange}
      />
    </section>
  )
}
