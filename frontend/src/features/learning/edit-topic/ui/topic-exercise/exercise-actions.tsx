'use client'

import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { TOPIC_EXERCISE_STATUS } from '@/entities/learning'
import { RemovalButtons } from './removal-buttons'
import { type ExerciseActionsProps } from './topic-exercise-model'

export function ExerciseActions(props: ExerciseActionsProps) {
  const { exercise } = props
  if (exercise.status === TOPIC_EXERCISE_STATUS.DELETED) return null
  return (
    <>
      {exercise.status === TOPIC_EXERCISE_STATUS.AVAILABLE && (
        <Button asChild variant='outline' size='sm'>
          <Link
            href={ROUTES.learningTestEdit(exercise.testId)}
            prefetch={false}
          >
            Edit exercise
          </Link>
        </Button>
      )}
      {exercise.draftPosition !== null && <RemovalButtons {...props} />}
    </>
  )
}
