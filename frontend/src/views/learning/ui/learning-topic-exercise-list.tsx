'use client'

import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import {
  TOPIC_EXERCISE_REMOVAL,
  TOPIC_EXERCISE_REMOVAL_KIND,
  TOPIC_EXERCISE_STATUS,
  type TopicExerciseRemovalChoice,
  type TopicExerciseState,
  canRestoreTopicExercise,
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

type MoveExercise = (testId: string, direction: -1 | 1) => void

function ReorderButtons({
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

function RestoreButton({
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
      disabled={isRestoreLocked(exercise.testId)}
      onClick={() => onRestore(exercise.testId)}
    >
      {pendingRestorationTestId === exercise.testId
        ? 'Retry restore'
        : 'Restore to draft'}
    </Button>
  )
}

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
