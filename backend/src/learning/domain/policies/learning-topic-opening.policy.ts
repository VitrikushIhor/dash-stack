export type LearningTopicOpeningAccess = {
  readonly ownerUserId: string | null;
  readonly visibility: string;
  readonly deletedAt: Date | null;
  readonly publishedAt: Date | null;
  readonly currentVersionId: string | null;
};

export function canOpenLearningTopic(
  topic: LearningTopicOpeningAccess,
  actorUserId?: string,
): boolean {
  if (topic.deletedAt !== null || topic.publishedAt === null || topic.currentVersionId === null) {
    return false;
  }
  if (actorUserId !== undefined && actorUserId === topic.ownerUserId) return true;
  return topic.visibility === 'PUBLIC' || topic.visibility === 'UNLISTED';
}

export function shouldCountLearningTopicOpening(input: {
  readonly isAuthorPreview: boolean;
  readonly excludeFromViewCount: boolean;
}): boolean {
  return !input.isAuthorPreview && !input.excludeFromViewCount;
}
