import { extractDocumentText } from './extract-document-text';
import type { LearningDocument } from './learning-document.types';
import { countTextGraphemes } from './count-text-graphemes';

export function countDocumentGraphemes(document: LearningDocument): number {
  return countTextGraphemes(extractDocumentText(document));
}
