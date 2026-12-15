import {
  LEARNING_PILL_TONE,
  type LearningPillTone,
  TOPIC_EXERCISE_STATUS,
  topicExerciseStatusLabel,
} from '@/entities/learning'
import { type TopicExercise } from './topic-exercise-model'

const PENDING_REMOVAL_PREFIX = 'Pending removal'

export function exerciseStatusTone(exercise: TopicExercise): LearningPillTone {
  if (exercise.status === TOPIC_EXERCISE_STATUS.RESTRICTED)
    return LEARNING_PILL_TONE.DESTRUCTIVE
  if (exercise.status === TOPIC_EXERCISE_STATUS.DELETED)
    return LEARNING_PILL_TONE.NEUTRAL
  return topicExerciseStatusLabel(exercise).startsWith(PENDING_REMOVAL_PREFIX)
    ? LEARNING_PILL_TONE.WARNING
    : LEARNING_PILL_TONE.SUCCESS
}
