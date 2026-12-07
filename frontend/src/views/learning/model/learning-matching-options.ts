export function shuffleMatchingElementsForOpening<T extends object>(
  elements: readonly T[],
  openingId: string,
  questionId: string
): T[] {
  const shuffled = [...elements]
  let state = seedFromString(`${openingId}\u0000${questionId}`)

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    const random = ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
    const swapIndex = Math.floor(random * (index + 1))
    const current = shuffled[index]
    const replacement = shuffled[swapIndex]
    if (!current || !replacement) continue
    shuffled[index] = replacement
    shuffled[swapIndex] = current
  }

  return shuffled
}

export function createMatchingPlaceholderValue(
  existingIds: readonly string[],
  preferredValue: string
): string {
  const usedIds = new Set(existingIds)
  let value = preferredValue
  while (usedIds.has(value)) value = `_${value}`
  return value
}

function seedFromString(value: string): number {
  let seed = 2_166_136_261
  for (let index = 0; index < value.length; index += 1) {
    seed = Math.imul(seed ^ value.charCodeAt(index), 16_777_619)
  }
  return seed >>> 0
}
