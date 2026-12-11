type OwnedTopicRow = {
  readonly ownerUserId: string;
  readonly deletedAt: Date | null;
};

export function isActiveTopicOwnedBy(
  topic: OwnedTopicRow | null,
  actorUserId: string,
): topic is OwnedTopicRow {
  if (topic === null || topic.deletedAt !== null) return false;
  return topic.ownerUserId === actorUserId;
}
