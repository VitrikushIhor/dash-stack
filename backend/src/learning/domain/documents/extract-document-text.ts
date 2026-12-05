import type { LearningDocument } from './learning-document.types';

export function extractDocumentText(document: LearningDocument): string {
  return document.content
    .map((paragraph) =>
      paragraph.content
        .map((node) => (node.type === 'text' ? node.text : ''))
        .join(''),
    )
    .join('\n');
}

export function extractDocumentGapIds(document: LearningDocument): readonly string[] {
  return document.content.flatMap((paragraph) =>
    paragraph.content.flatMap((node) => (node.type === 'gap' ? [node.gapId] : [])),
  );
}
