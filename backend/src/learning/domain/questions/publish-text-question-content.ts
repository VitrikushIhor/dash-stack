import { validateTextQuestionPublication } from './validate-text-question-publication';
import type { PublishedTextQuestionContent, TextQuestionDraftContent } from './text-answer.types';

export function publishTextQuestionContent(
  draft: TextQuestionDraftContent,
): PublishedTextQuestionContent {
  validateTextQuestionPublication(draft);
  return structuredClone(draft);
}
