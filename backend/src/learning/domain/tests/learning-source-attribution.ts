export const LEARNING_SOURCE_ATTRIBUTION_FALLBACK = {
  DELETED_AUTHOR_NAME: 'Deleted user',
  UNNAMED_AUTHOR_NAME: 'Learning author',
} as const;

export interface LearningSourceAuthorRecord {
  readonly firstName: string | null;
  readonly lastName: string | null;
  readonly avatar: string | null;
  readonly deletedAt: Date | null;
}

export interface LearningSourceAttribution {
  readonly displayName: string;
  readonly avatarKey: string | null;
}

export function toLearningSourceAttribution(
  author: LearningSourceAuthorRecord | null,
): LearningSourceAttribution {
  // A missing author counts as deleted: undefined !== null.
  if (author?.deletedAt !== null) {
    return {
      displayName: LEARNING_SOURCE_ATTRIBUTION_FALLBACK.DELETED_AUTHOR_NAME,
      avatarKey: null,
    };
  }

  const displayName = [author.firstName, author.lastName]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part.length > 0)
    .join(' ');
  const avatarKey = author.avatar?.trim() ?? '';

  return {
    displayName:
      displayName.length > 0
        ? displayName
        : LEARNING_SOURCE_ATTRIBUTION_FALLBACK.UNNAMED_AUTHOR_NAME,
    avatarKey: avatarKey.length > 0 ? avatarKey : null,
  };
}
