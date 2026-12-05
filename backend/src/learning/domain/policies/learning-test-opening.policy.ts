export const LEARNING_OPENING_LIFETIME_MS = 24 * 60 * 60 * 1_000;
export const LEARNING_OPERATION_RECEIPT_LIFETIME_MS = 12 * 60 * 60 * 1_000;

export type LearningTestOpeningAccess = {
  readonly deletedAt: Date | null;
  readonly topicId: string | null;
  readonly currentVersionId: string | null;
  readonly visibility: string | null;
  readonly ownerUserId: string | null;
};

export function canOpenLearningTest(
  access: LearningTestOpeningAccess,
  actorUserId?: string,
): boolean {
  if (access.deletedAt !== null || access.topicId !== null || access.currentVersionId === null) {
    return false;
  }
  if (actorUserId !== undefined && actorUserId === access.ownerUserId) return true;
  return access.visibility === 'PUBLIC' || access.visibility === 'UNLISTED';
}

export function shouldCountLearningTestOpening(input: {
  readonly isAuthorPreview: boolean;
  readonly excludeFromViewCount: boolean;
}): boolean {
  return !input.isAuthorPreview && !input.excludeFromViewCount;
}

export function isLearningOperationReceiptExpired(expiresAt: Date, now: Date): boolean {
  return expiresAt <= now;
}

export function isLearningOpeningExpired(expiresAt: Date, now: Date): boolean {
  return expiresAt <= now;
}
