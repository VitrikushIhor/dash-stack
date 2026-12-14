'use client'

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
    <>
      <Button
        type='button'
        variant='outline'
        size='sm'
        aria-label={`Move ${name} up`}
        disabled={disabled || index === 0}
        onClick={() => onMove(exercise.testId, -1)}
      >
        Move up
      </Button>
      <Button
        type='button'
        variant='outline'
        size='sm'
        aria-label={`Move ${name} down`}
        disabled={disabled || index === exerciseOrder.length - 1}
        onClick={() => onMove(exercise.testId, 1)}
      >
        Move down
      </Button>
    </>
  )
}
