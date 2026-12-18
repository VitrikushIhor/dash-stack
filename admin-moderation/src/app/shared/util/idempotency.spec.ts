import { describe, expect, it } from 'vitest'
import { createIdempotencyKey, createIdempotencyKeyTracker } from './idempotency'

function sequence(): () => string {
  let n = 0
  return () => `key-${++n}`
}

describe('createIdempotencyKey', () => {
  it('should return distinct UUIDs', () => {
    const first = createIdempotencyKey()
    expect(first).toMatch(/^[0-9a-f-]{36}$/)
    expect(createIdempotencyKey()).not.toBe(first)
  })
})

describe('createIdempotencyKeyTracker', () => {
  it('should reuse the key for equal values', () => {
    const tracker = createIdempotencyKeyTracker(sequence())
    expect(tracker.keyFor({ reason: 'same reason' })).toBe('key-1')
    expect(tracker.keyFor({ reason: 'same reason' })).toBe('key-1')
  })

  it('should create a new key when a value changes', () => {
    const tracker = createIdempotencyKeyTracker(sequence())
    tracker.keyFor({ reason: 'first reason' })
    expect(tracker.keyFor({ reason: 'second reason' })).toBe('key-2')
  })

  it('should create a new key after release', () => {
    const tracker = createIdempotencyKeyTracker(sequence())
    tracker.keyFor({ reason: 'same reason' })
    tracker.release()
    expect(tracker.keyFor({ reason: 'same reason' })).toBe('key-2')
  })
})
