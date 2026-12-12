/** Returns a select value that cannot collide with any element ID. */
export function createPlaceholderValue(
  existingIds: readonly string[],
  preferredValue: string
): string {
  const usedIds = new Set(existingIds)
  let value = preferredValue
  while (usedIds.has(value)) value = `_${value}`
  return value
}
