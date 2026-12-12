export const LEARNING_MODERATION_CASE_STATE = {
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
} as const;

export const LEARNING_MODERATION_CASE_SCOPE = {
  TEST: 'TEST',
  TEST_LINEAGE: 'TEST_LINEAGE',
  TOPIC: 'TOPIC',
} as const;

export type LearningModerationCaseScope =
  (typeof LEARNING_MODERATION_CASE_SCOPE)[keyof typeof LEARNING_MODERATION_CASE_SCOPE];

const CASE_SCOPES: ReadonlySet<string> = new Set(Object.values(LEARNING_MODERATION_CASE_SCOPE));

export function isLearningModerationCaseScope(value: string): value is LearningModerationCaseScope {
  return CASE_SCOPES.has(value);
}

export const LEARNING_MODERATION_REVIEW = {
  DEFAULT_LINEAGE_PREVIEW_PAGE_SIZE: 20,
  MAX_LINEAGE_PREVIEW_PAGE_SIZE: 50,
  MAX_TEST_ID_LENGTH: 128,
  MIN_REASON_LENGTH: 8,
  MAX_REASON_LENGTH: 500,
  PUBLIC_REVIEW_REASON: 'PUBLIC_OR_UNLISTED_CONTENT_REVIEW',
  LINEAGE_BLOCK_CONFIRMATION: 'CONFIRM_LEARNING_LINEAGE_BLOCK',
  CASE_RESOLUTION_CONFIRMATION: 'CONFIRM_LEARNING_MODERATION_CASE_RESOLUTION',
  CONTENT_PURGE_CONFIRMATION: 'CONFIRM_LEARNING_CONTENT_PERMANENT_DELETION',
  EVIDENCE_RETENTION_DAYS: 30,
  PUBLIC_LINEAGE_PREVIEW_REASON: 'PUBLIC_OR_UNLISTED_LINEAGE_IMPACT_PREVIEW',
} as const;

// Open cases always retain evidence; closed cases retain it until their evidence expires.
export function isWithinEvidenceRetention(
  moderationCase: { readonly state: string; readonly evidenceExpiresAt: Date | null },
  now: Date,
): boolean {
  const { state, evidenceExpiresAt } = moderationCase;
  if (state === LEARNING_MODERATION_CASE_STATE.OPEN) return true;
  if (state !== LEARNING_MODERATION_CASE_STATE.CLOSED || evidenceExpiresAt === null) return false;
  return evidenceExpiresAt > now;
}
