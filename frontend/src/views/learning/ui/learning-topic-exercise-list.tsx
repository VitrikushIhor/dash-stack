'use client'

import Link from 'next/link'
import { Button } from '@/shared/ui/core/button'
import {
  TOPIC_EXERCISE_REMOVAL,
  TOPIC_EXERCISE_REMOVAL_KIND,
  TOPIC_EXERCISE_STATUS,
  type TopicExerciseRemovalChoice,
  type TopicExerciseState,
  topicExerciseRemovalKind,
  topicExerciseStatusLabel,
} from '../model/learning-topic-exercise'

type TopicExercise = TopicExerciseState & {
  readonly testId: string
  readonly title: string | null
}

type RemoveExercise = (
  testId?: string,
  choice?: TopicExerciseRemovalChoice
) => void

type ExerciseActionsProps = {
  readonly exercise: TopicExercise
  readonly removalDisabled: boolean
  readonly onRemove: RemoveExercise
}

function positionSummary(exercise: TopicExercise): string {
  const draft =
    exercise.draftPosition === null
      ? 'Not in draft'
      : `Draft position ${exercise.draftPosition + 1}`
  if (exercise.publishedPosition === null) return draft
  return `${draft} · Published position ${exercise.publishedPosition + 1}`
}

function RemovalButtons({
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

function ExerciseActions(props: ExerciseActionsProps) {
  const { exercise } = props
  if (exercise.status === TOPIC_EXERCISE_STATUS.DELETED) return null
  return (
    <>
      {exercise.status === TOPIC_EXERCISE_STATUS.AVAILABLE && (
        <Button asChild variant='outline' size='sm'>
          <Link
            href={`/learning/tests/${encodeURIComponent(exercise.testId)}/edit`}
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

export function LearningTopicExerciseList({
  exercises,
  pendingRemovalTestId,
  isRemovingExercise,
  onRemove,
}: {
  readonly exercises: readonly TopicExercise[]
  readonly pendingRemovalTestId: string | null
  readonly isRemovingExercise: boolean
  readonly onRemove: RemoveExercise
}) {
  if (exercises.length === 0) {
    return (
      <p className='text-muted-foreground rounded-md border border-dashed p-4 text-sm'>
        No exercises have been added to this topic yet.
      </p>
    )
  }
  const removalDisabled = isRemovingExercise || pendingRemovalTestId !== null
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
