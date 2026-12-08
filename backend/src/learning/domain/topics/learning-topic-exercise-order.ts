export function isExactLearningTopicExerciseOrder(
  currentExerciseIds: readonly string[],
  requestedOrder: readonly string[],
): boolean {
  if (currentExerciseIds.length !== requestedOrder.length) return false;
  const currentIds = new Set(currentExerciseIds);
  return (
    currentIds.size === currentExerciseIds.length &&
    new Set(requestedOrder).size === requestedOrder.length &&
    requestedOrder.every((testId) => currentIds.has(testId))
  );
}
