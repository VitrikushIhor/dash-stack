export type IdempotencyKeyTracker = {
  keyFor: (values: unknown) => string
  release: () => void
}

export function createIdempotencyKey(): string {
  return crypto.randomUUID()
}

export function createIdempotencyKeyTracker(
  generate: () => string = createIdempotencyKey
): IdempotencyKeyTracker {
  let snapshot: string | null = null
  let key: string | null = null

  return {
    keyFor(values) {
      const next = JSON.stringify(values)
      if (key === null || snapshot !== next) {
        snapshot = next
        key = generate()
      }
      return key
    },
    release() {
      snapshot = null
      key = null
    },
  }
}
