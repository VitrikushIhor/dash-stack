'use client'

import { Button } from '@/shared/ui/core/button'
import { canRestoreTopicExercise } from '@/entities/learning'
import { type TopicExercise } from './topic-exercise-model'

export function RestoreButton({
  exercise,
  pendingRestorationTestId,
  isRestoreLocked,
  onRestore,
}: {
  readonly exercise: TopicExercise
  readonly pendingRestorationTestId: string | null
  readonly isRestoreLocked: (testId: string) => boolean
  readonly onRestore: (testId: string) => void
}) {
  if (!canRestoreTopicExercise(exercise)) return null
  return (
    <Button
      type='button'
      variant='outline'
      size='sm'
      className='border-primary text-primary hover:text-primary'
      disabled={isRestoreLocked(exercise.testId)}
      onClick={() => onRestore(exercise.testId)}
    >
      {pendingRestorationTestId === exercise.testId
        ? 'Retry restore'
        : 'Restore to draft'}
    </Button>
  )
}
