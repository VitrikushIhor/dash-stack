'use client'

import { Button } from '@/shared/ui/core/button'
import {
  TOPIC_EXERCISE_REMOVAL,
  TOPIC_EXERCISE_REMOVAL_KIND,
  type TopicExerciseRemovalChoice,
  topicExerciseRemovalKind,
} from '@/entities/learning'
import { type ExerciseActionsProps } from './topic-exercise-model'

export function RemovalButtons({
  exercise,
  removalDisabled,
  onRemove,
}: ExerciseActionsProps) {
  const remove = (choice: TopicExerciseRemovalChoice) => () =>
    onRemove(exercise.testId, choice)
  switch (topicExerciseRemovalKind(exercise)) {
    case TOPIC_EXERCISE_REMOVAL_KIND.PUBLISHED:
      return (
        <Button
          type='button'
          variant='outline'
          size='sm'
          disabled={removalDisabled}
          onClick={() => onRemove(exercise.testId)}
        >
          Remove from draft
        </Button>
      )
    case TOPIC_EXERCISE_REMOVAL_KIND.RESTRICTED_COPY:
      return (
        <Button
          type='button'
          variant='destructive'
          size='sm'
          disabled={removalDisabled}
          onClick={remove(TOPIC_EXERCISE_REMOVAL.DELETE)}
        >
          Delete restricted test
        </Button>
      )
    case TOPIC_EXERCISE_REMOVAL_KIND.COPY:
      return (
        <>
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={removalDisabled}
            onClick={remove(TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE)}
          >
            Keep private
          </Button>
          <Button
            type='button'
            variant='destructive'
            size='sm'
            disabled={removalDisabled}
            onClick={remove(TOPIC_EXERCISE_REMOVAL.DELETE)}
          >
            Delete copy
          </Button>
        </>
      )
  }
}
