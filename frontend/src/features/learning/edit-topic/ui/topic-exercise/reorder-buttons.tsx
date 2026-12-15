'use client'

import { ArrowDown, ArrowUp } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import { type MoveExercise, type TopicExercise } from './topic-exercise-model'

export function ReorderButtons({
  exercise,
  exerciseOrder,
  disabled,
  onMove,
}: {
  readonly exercise: TopicExercise
  readonly exerciseOrder: readonly string[]
  readonly disabled: boolean
  readonly onMove: MoveExercise
}) {
  if (exercise.draftPosition === null) return null
  const index = exerciseOrder.indexOf(exercise.testId)
  const name = exercise.title ?? 'exercise'
  return (
    <div className='flex flex-col gap-1'>
      <Button
        type='button'
        variant='outline'
        size='sm'
        className='h-6 w-8 p-0'
        aria-label={`Move ${name} up`}
        disabled={disabled || index === 0}
        onClick={() => onMove(exercise.testId, -1)}
      >
        <ArrowUp className='size-3.5' aria-hidden='true' />
      </Button>
      <Button
        type='button'
        variant='outline'
        size='sm'
        className='h-6 w-8 p-0'
        aria-label={`Move ${name} down`}
        disabled={disabled || index === exerciseOrder.length - 1}
        onClick={() => onMove(exercise.testId, 1)}
      >
        <ArrowDown className='size-3.5' aria-hidden='true' />
      </Button>
    </div>
  )
}
