'use client'

import { Button } from '@/shared/ui/core/button'
import { topicExerciseStatusLabel } from '@/entities/learning'
import { ExerciseActions } from './topic-exercise/exercise-actions'
import { ReorderButtons } from './topic-exercise/reorder-buttons'
import { RestoreButton } from './topic-exercise/restore-button'
import {
  type MoveExercise,
  type RemoveExercise,
  type TopicExercise,
  positionSummary,
} from './topic-exercise/topic-exercise-model'

export function LearningTopicExerciseList({
  exercises,
  pendingRemovalTestId,
  isRemovingExercise,
  onRemove,
  exerciseOrder,
  reorderDisabled,
  onMove,
  pendingRestorationTestId,
  isRestoreLocked,
  onRestore,
}: {
  readonly exercises: readonly TopicExercise[]
  readonly pendingRemovalTestId: string | null
  readonly isRemovingExercise: boolean
  readonly onRemove: RemoveExercise
  readonly exerciseOrder: readonly string[]
  readonly reorderDisabled: boolean
  readonly onMove: MoveExercise
  readonly pendingRestorationTestId: string | null
  readonly isRestoreLocked: (testId: string) => boolean
  readonly onRestore: (testId: string) => void
}) {
  if (exercises.length === 0) {
    return (
      <p className='text-muted-foreground rounded-md border border-dashed p-4 text-sm'>
        No exercises have been added to this topic yet.
      </p>
    )
  }
  const removalDisabled = [
    isRemovingExercise,
    pendingRemovalTestId !== null,
    pendingRestorationTestId !== null,
  ].some(Boolean)
  return (
    <ol className='space-y-2'>
      {exercises.map((exercise) => (
        <li
          key={exercise.testId}
          className='flex items-center justify-between gap-4 rounded-md border p-3'
        >
          <div>
            <p className='font-medium'>
              {exercise.title ?? 'Exercise unavailable'}
            </p>
            <p className='text-muted-foreground text-sm'>
              {positionSummary(exercise)}
            </p>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='text-muted-foreground text-xs'>
              {topicExerciseStatusLabel(exercise)}
            </span>
            <RestoreButton
              exercise={exercise}
              pendingRestorationTestId={pendingRestorationTestId}
              isRestoreLocked={isRestoreLocked}
              onRestore={onRestore}
            />
            <ReorderButtons
              exercise={exercise}
              exerciseOrder={exerciseOrder}
              disabled={reorderDisabled}
              onMove={onMove}
            />
            <ExerciseActions
              exercise={exercise}
              removalDisabled={removalDisabled}
              onRemove={onRemove}
            />
            {pendingRemovalTestId === exercise.testId &&
              !isRemovingExercise && (
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => onRemove()}
                >
                  Retry removal
                </Button>
              )}
          </div>
        </li>
      ))}
    </ol>
  )
}
