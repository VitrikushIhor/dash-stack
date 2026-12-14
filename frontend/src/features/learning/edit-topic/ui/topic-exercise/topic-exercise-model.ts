import {
  type TopicExerciseRemovalChoice,
  type TopicExerciseState,
} from '@/entities/learning'

export type TopicExercise = TopicExerciseState & {
  readonly testId: string
  readonly title: string | null
}

export type RemoveExercise = (
  testId?: string,
  choice?: TopicExerciseRemovalChoice
) => void

export type MoveExercise = (testId: string, direction: -1 | 1) => void

export type ExerciseActionsProps = {
  readonly exercise: TopicExercise
  readonly removalDisabled: boolean
  readonly onRemove: RemoveExercise
}

export function positionSummary(exercise: TopicExercise): string {
  const draft =
    exercise.draftPosition === null
      ? 'Not in draft'
      : `Draft position ${exercise.draftPosition + 1}`
  if (exercise.publishedPosition === null) return draft
  return `${draft} · Published position ${exercise.publishedPosition + 1}`
}
