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
  if (author === null || author.deletedAt !== null) {
    return { displayName: 'Deleted user', avatarKey: null };
  }

  const displayName = [author.firstName, author.lastName]
    .filter((part): part is string => part !== null && part.trim().length > 0)
    .map((part) => part.trim())
    .join(' ');

  return {
    displayName: displayName.length > 0 ? displayName : 'Learning author',
    avatarKey: author.avatar?.trim() || null,
  };
}
