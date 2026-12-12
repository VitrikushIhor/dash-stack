import { extractDocumentText } from './extract-document-text';
import type { GapLearningDocument, LearningDocument } from './learning-document.types';
import { countTextGraphemes } from './count-text-graphemes';

export function countDocumentGraphemes(document: LearningDocument | GapLearningDocument): number {
  return countTextGraphemes(extractDocumentText(document));
}
