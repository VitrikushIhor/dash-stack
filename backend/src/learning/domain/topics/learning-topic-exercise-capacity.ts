import { LEARNING_TOPIC_LIMITS } from './learning-topic-limits';

export function canAppendLearningTopicExercise(currentCount: number): boolean {
  return (
    Number.isSafeInteger(currentCount) &&
    currentCount >= 0 &&
    currentCount < LEARNING_TOPIC_LIMITS.MAX_EXERCISES
  );
}
