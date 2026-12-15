import { describe, expect, it } from 'vitest'
import { LEARNING_PILL_TONE } from '@/entities/learning'
import { exerciseStatusTone } from './exercise-status-tone'
import { type TopicExercise } from './topic-exercise-model'

function exercise(overrides: Partial<TopicExercise>): TopicExercise {
  return {
    testId: 'test-1',
    title: 'Exercise',
    status: 'AVAILABLE',
    draftPosition: 0,
    publishedPosition: 0,
    ...overrides,
  }
}

describe('exerciseStatusTone', () => {
  it('should_map_available_to_success', () => {
    expect(exerciseStatusTone(exercise({}))).toBe(LEARNING_PILL_TONE.SUCCESS)
  })

  it('should_map_restricted_to_destructive', () => {
    expect(exerciseStatusTone(exercise({ status: 'RESTRICTED' }))).toBe(
      LEARNING_PILL_TONE.DESTRUCTIVE
    )
  })

  it('should_map_deleted_to_neutral', () => {
    expect(exerciseStatusTone(exercise({ status: 'DELETED' }))).toBe(
      LEARNING_PILL_TONE.NEUTRAL
    )
  })

  it('should_map_pending_removal_to_warning', () => {
    expect(
      exerciseStatusTone(
        exercise({ draftPosition: null, publishedPosition: 0 })
      )
    ).toBe(LEARNING_PILL_TONE.WARNING)
  })
})
