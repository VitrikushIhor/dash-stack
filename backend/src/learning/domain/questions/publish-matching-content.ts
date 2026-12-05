import type { MatchingDraftContent, PublishedMatchingContent } from './matching.types';
import { validateMatchingPublication } from './validate-matching-publication';

export function publishMatchingContent(draft: MatchingDraftContent): PublishedMatchingContent {
  validateMatchingPublication(draft);
  return structuredClone(draft);
}
