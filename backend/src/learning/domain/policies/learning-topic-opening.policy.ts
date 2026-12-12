import { LEARNING_TEST_VISIBILITY } from '../enums/learning-test-visibility';

export type LearningTopicOpeningAccess = {
  readonly ownerUserId: string | null;
  readonly visibility: string;
  readonly deletedAt: Date | null;
  readonly publishedAt: Date | null;
  readonly currentVersionId: string | null;
};

const LINK_OPENABLE_VISIBILITIES: readonly string[] = [
  LEARNING_TEST_VISIBILITY.PUBLIC,
  LEARNING_TEST_VISIBILITY.UNLISTED,
];

function hasLivePublication(topic: LearningTopicOpeningAccess): boolean {
  if (topic.deletedAt !== null) return false;
  return topic.publishedAt !== null && topic.currentVersionId !== null;
}

export function isLearningTopicAuthor(
  topic: Pick<LearningTopicOpeningAccess, 'ownerUserId'>,
  actorUserId?: string,
): boolean {
  return actorUserId !== undefined && actorUserId === topic.ownerUserId;
}

export function canOpenLearningTopic(
  topic: LearningTopicOpeningAccess,
  actorUserId?: string,
): boolean {
  if (!hasLivePublication(topic)) return false;
  if (isLearningTopicAuthor(topic, actorUserId)) return true;
  return LINK_OPENABLE_VISIBILITIES.includes(topic.visibility);
}

export function shouldCountLearningTopicOpening(input: {
  readonly isAuthorPreview: boolean;
  readonly excludeFromViewCount: boolean;
}): boolean {
  return !input.isAuthorPreview && !input.excludeFromViewCount;
}
