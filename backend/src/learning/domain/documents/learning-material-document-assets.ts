import type {
  LearningMaterialBlock,
  LearningMaterialDocument,
} from './learning-material-document.types';

function countBlockImages(block: LearningMaterialBlock): number {
  switch (block.type) {
    case 'figure':
      return 1;
    case 'paragraph':
    case 'heading':
      return 0;
    case 'blockquote':
      return block.content.reduce((count, paragraph) => count + countBlockImages(paragraph), 0);
    case 'bulletList':
    case 'orderedList':
      return block.content.reduce(
        (count, item) =>
          count + item.content.reduce((itemCount, child) => itemCount + countBlockImages(child), 0),
        0,
      );
  }
}

export function countLearningMaterialImages(document: LearningMaterialDocument): number {
  return document.content.reduce((count, block) => count + countBlockImages(block), 0);
}

function collectBlockAssetIds(block: LearningMaterialBlock, assetIds: Set<string>): void {
  switch (block.type) {
    case 'figure':
      assetIds.add(block.assetId);
      return;
    case 'paragraph':
    case 'heading':
      return;
    case 'blockquote':
      block.content.forEach((paragraph) => collectBlockAssetIds(paragraph, assetIds));
      return;
    case 'bulletList':
    case 'orderedList':
      block.content.forEach((item) =>
        item.content.forEach((child) => collectBlockAssetIds(child, assetIds)),
      );
  }
}

export function extractLearningMaterialAssetIds(document: LearningMaterialDocument): string[] {
  const assetIds = new Set<string>();
  document.content.forEach((block) => collectBlockAssetIds(block, assetIds));
  return [...assetIds].sort();
}
