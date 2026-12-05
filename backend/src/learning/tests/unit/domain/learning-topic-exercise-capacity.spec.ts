import { LEARNING_TOPIC_LIMITS } from '../../../domain/topics/learning-topic-limits';
import { canAppendLearningTopicExercise } from '../../../domain/topics/learning-topic-exercise-capacity';

describe('canAppendLearningTopicExercise', () => {
  it('should_allow_the_fiftieth_exercise_when_the_topic_has_49', () => {
    expect(LEARNING_TOPIC_LIMITS.MAX_EXERCISES).toBe(50);
    expect(canAppendLearningTopicExercise(49)).toBe(true);
  });

  it('should_reject_an_addition_when_the_topic_already_has_50_exercises', () => {
    expect(canAppendLearningTopicExercise(50)).toBe(false);
  });
});
