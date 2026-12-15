'use client'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/core/button'
import {
  LearningStatusPill,
  TOPIC_EXERCISE_STATUS,
  topicExerciseStatusLabel,
} from '@/entities/learning'
import { ExerciseActions } from './topic-exercise/exercise-actions'
import { exerciseStatusTone } from './topic-exercise/exercise-status-tone'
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
          className={cn(
            'bg-card flex flex-wrap items-center justify-between gap-4 rounded-lg border p-3',
            exercise.status === TOPIC_EXERCISE_STATUS.DELETED &&
              'bg-muted/50 text-muted-foreground'
          )}
        >
          <div className='flex items-center gap-3'>
            <ReorderButtons
              exercise={exercise}
              exerciseOrder={exerciseOrder}
              disabled={reorderDisabled}
              onMove={onMove}
            />
            <div>
              <p className='font-medium'>
                {exercise.title ?? 'Exercise unavailable'}
              </p>
              <p className='text-muted-foreground text-sm'>
                {positionSummary(exercise)}
              </p>
            </div>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <LearningStatusPill tone={exerciseStatusTone(exercise)}>
              {topicExerciseStatusLabel(exercise)}
            </LearningStatusPill>
            <RestoreButton
              exercise={exercise}
              pendingRestorationTestId={pendingRestorationTestId}
              isRestoreLocked={isRestoreLocked}
              onRestore={onRestore}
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
