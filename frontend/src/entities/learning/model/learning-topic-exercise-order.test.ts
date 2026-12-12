import { describe, expect, it } from 'vitest'
import {
  getLearningTopicExerciseOrder,
  moveLearningTopicExercise,
} from './learning-topic-exercise-order'

describe('Learning topic exercise ordering', () => {
  const exercises = [
    { testId: 'test-a', draftPosition: 0 },
    { testId: 'test-b', draftPosition: 1 },
    { testId: 'test-removed', draftPosition: null },
  ]

  it('should_return_draft_exercise_ids_in_position_order', () => {
    expect(
      getLearningTopicExerciseOrder([
        exercises[1]!,
        exercises[2]!,
        exercises[0]!,
      ])
    ).toEqual(['test-a', 'test-b'])
  })

  it('should_move_an_active_exercise_and_keep_pending_removals_after_it', () => {
    expect(moveLearningTopicExercise(exercises, 'test-b', -1)).toEqual([
      { testId: 'test-b', draftPosition: 0 },
      { testId: 'test-a', draftPosition: 1 },
      { testId: 'test-removed', draftPosition: null },
    ])
  })

  it('should_leave_order_unchanged_when_moving_past_an_endpoint', () => {
    expect(moveLearningTopicExercise(exercises, 'test-a', -1)).toEqual(
      exercises
    )
  })

  it('should_not_move_a_pending_removal_into_the_draft_order', () => {
    expect(moveLearningTopicExercise(exercises, 'test-removed', -1)).toEqual(
      exercises
    )
  })
})
