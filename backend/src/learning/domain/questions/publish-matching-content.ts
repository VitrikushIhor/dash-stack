import type { MatchingDraftContent } from './matching.types';
import { validateMatchingPublication } from './validate-matching-publication';

export function publishMatchingContent(draft: MatchingDraftContent): MatchingDraftContent {
  validateMatchingPublication(draft);
  return structuredClone(draft);
}
