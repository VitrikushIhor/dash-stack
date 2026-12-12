export function hasUniqueIds(ids: readonly string[]): boolean {
  return new Set(ids).size === ids.length;
}

export function isExactLearningTopicExerciseOrder(
  currentExerciseIds: readonly string[],
  requestedOrder: readonly string[],
): boolean {
  if (currentExerciseIds.length !== requestedOrder.length) return false;
  if (!hasUniqueIds(currentExerciseIds) || !hasUniqueIds(requestedOrder)) return false;
  const currentIds = new Set(currentExerciseIds);
  return requestedOrder.every((testId) => currentIds.has(testId));
}
