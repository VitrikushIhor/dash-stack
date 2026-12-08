export function isValidModerationReviewReason(reason: string): boolean {
  const normalized = reason.trim();
  return normalized.length >= 8 && normalized.length <= 500 && !/[\r\n\t]/u.test(normalized);
}
