import type {
  GapLearningDocument,
  GapPromptParagraph,
  LearningDocument,
} from './learning-document.types';

export function extractDocumentText(document: LearningDocument | GapLearningDocument): string {
  return extractBlocks(document.content);
}

export function extractDocumentGapIds(document: GapLearningDocument): readonly string[] {
  return document.content.flatMap((block) =>
    gapParagraphs(block).flatMap((paragraph) =>
      paragraph.content.flatMap((node) => (node.type === 'gap' ? [node.gapId] : [])),
    ),
  );
}

function extractBlocks(
  blocks: LearningDocument['content'] | GapLearningDocument['content'],
): string {
  const renderedBlocks = blocks.flatMap((block) =>
    block.type === 'paragraph'
      ? [block.content.map((node) => (node.type === 'text' ? node.text : '')).join('')]
      : block.content.flatMap((item) =>
          item.content.map((paragraph) =>
            paragraph.content.map((node) => (node.type === 'text' ? node.text : '')).join(''),
          ),
        ),
  );
  return renderedBlocks.join('\n');
}

function gapParagraphs(
  block: GapLearningDocument['content'][number],
): readonly GapPromptParagraph[] {
  return block.type === 'paragraph' ? [block] : block.content.flatMap((item) => item.content);
}
