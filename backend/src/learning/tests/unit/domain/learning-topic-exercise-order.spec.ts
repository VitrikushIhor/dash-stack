import { isExactLearningTopicExerciseOrder } from '../../../domain/topics/learning-topic-exercise-order';

describe('Learning topic exercise order', () => {
  it('should_accept_a_permutation_of_all_current_exercises', () => {
    expect(isExactLearningTopicExerciseOrder(['test-a', 'test-b'], ['test-b', 'test-a'])).toBe(
      true,
    );
  });

  it.each([
    { current: ['test-a', 'test-b'], requested: ['test-a'] },
    { current: ['test-a'], requested: ['test-a', 'test-b'] },
    { current: ['test-a', 'test-b'], requested: ['test-a', 'test-a'] },
  ])('should_reject_a_missing_extra_or_duplicate_id_%o', ({ current, requested }) => {
    expect(isExactLearningTopicExerciseOrder(current, requested)).toBe(false);
  });

  it('should_accept_an_empty_order_for_a_topic_without_exercises', () => {
    expect(isExactLearningTopicExerciseOrder([], [])).toBe(true);
  });
});
