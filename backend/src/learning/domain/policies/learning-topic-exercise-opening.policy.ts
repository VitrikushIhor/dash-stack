import { LEARNING_TEST_VISIBILITY } from '../enums/learning-test-visibility';
import type { LearningTopicOpeningAccess } from './learning-topic-opening.policy';

type LearningTopicExerciseOpeningAccess = LearningTopicOpeningAccess & {
  readonly topicId: string;
  readonly topicHasActiveRestriction: boolean;
  readonly testTopicId: string | null;
  readonly testDeletedAt: Date | null;
  readonly isMemberOfCurrentPublication: boolean;
};

export function canOpenLearningTopicExercise(
  access: LearningTopicExerciseOpeningAccess,
  actorUserId?: string,
): boolean {
  if (
    access.deletedAt !== null ||
    access.publishedAt === null ||
    access.currentVersionId === null ||
    access.topicHasActiveRestriction ||
    access.testTopicId !== access.topicId ||
    access.testDeletedAt !== null ||
    !access.isMemberOfCurrentPublication
  ) {
    return false;
  }

  if (actorUserId !== undefined && actorUserId === access.ownerUserId) return true;
  return (
    access.visibility === LEARNING_TEST_VISIBILITY.PUBLIC ||
    access.visibility === LEARNING_TEST_VISIBILITY.UNLISTED
  );
}
