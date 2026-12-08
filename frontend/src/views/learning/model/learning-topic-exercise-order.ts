export type LearningTopicExercisePosition = {
  readonly testId: string
  readonly draftPosition: number | null
}

export function getLearningTopicExerciseOrder(
  exercises: readonly LearningTopicExercisePosition[]
): string[] {
  return exercises
    .filter(
      (
        exercise
      ): exercise is LearningTopicExercisePosition & {
        draftPosition: number
      } => exercise.draftPosition !== null
    )
    .toSorted((left, right) => left.draftPosition - right.draftPosition)
    .map((exercise) => exercise.testId)
}

export function moveLearningTopicExercise<
  Exercise extends LearningTopicExercisePosition,
>(
  exercises: readonly Exercise[],
  testId: string,
  direction: -1 | 1
): Exercise[] {
  const draftExercises = exercises
    .filter(
      (exercise): exercise is Exercise & { draftPosition: number } =>
        exercise.draftPosition !== null
    )
    .toSorted((left, right) => left.draftPosition - right.draftPosition)
  const currentPosition = draftExercises.findIndex(
    (exercise) => exercise.testId === testId
  )
  const nextPosition = currentPosition + direction
  if (
    currentPosition < 0 ||
    nextPosition < 0 ||
    nextPosition >= draftExercises.length
  ) {
    return [...exercises]
  }

  const reorderedExercises = [...draftExercises]
  const [movedExercise] = reorderedExercises.splice(currentPosition, 1)
  if (!movedExercise) return [...exercises]
  reorderedExercises.splice(nextPosition, 0, movedExercise)

  return [
    ...reorderedExercises.map((exercise, position) => ({
      ...exercise,
      draftPosition: position,
    })),
    ...exercises.filter((exercise) => exercise.draftPosition === null),
  ]
}
