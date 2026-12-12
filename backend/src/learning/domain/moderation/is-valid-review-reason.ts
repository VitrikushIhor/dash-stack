import { LEARNING_MODERATION_REVIEW } from './learning-moderation';

const LINE_BREAK_OR_TAB_PATTERN = /[\r\n\t]/u;

export function isValidModerationReviewReason(reason: string): boolean {
  const normalized = reason.trim();
  return [
    normalized.length >= LEARNING_MODERATION_REVIEW.MIN_REASON_LENGTH,
    normalized.length <= LEARNING_MODERATION_REVIEW.MAX_REASON_LENGTH,
    !LINE_BREAK_OR_TAB_PATTERN.test(normalized),
  ].every(Boolean);
}
