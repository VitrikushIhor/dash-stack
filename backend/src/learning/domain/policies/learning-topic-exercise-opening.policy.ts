import {
  type LearningTopicOpeningAccess,
  canOpenLearningTopic,
} from './learning-topic-opening.policy';

type LearningTopicExerciseOpeningAccess = LearningTopicOpeningAccess & {
  readonly topicId: string;
  readonly topicHasActiveRestriction: boolean;
  readonly testTopicId: string | null;
  readonly testDeletedAt: Date | null;
  readonly isMemberOfCurrentPublication: boolean;
};

// The exercise must still belong to the topic, be part of its current publication, and
// neither the topic nor the test may be restricted or deleted.
function isLiveTopicExercise(access: LearningTopicExerciseOpeningAccess): boolean {
  if (access.topicHasActiveRestriction || access.testDeletedAt !== null) return false;
  return access.testTopicId === access.topicId && access.isMemberOfCurrentPublication;
}

export function canOpenLearningTopicExercise(
  access: LearningTopicExerciseOpeningAccess,
  actorUserId?: string,
): boolean {
  return isLiveTopicExercise(access) && canOpenLearningTopic(access, actorUserId);
}
