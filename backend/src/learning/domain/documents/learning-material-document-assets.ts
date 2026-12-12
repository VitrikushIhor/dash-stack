import {
  type LearningMaterialBlock,
  type LearningMaterialDocument,
  type LearningMaterialFigure,
  MATERIAL_LIST_TYPE,
  MATERIAL_NODE_TYPE,
} from './learning-material-document.types';

// Recursion is bounded by the document depth budget checked during parsing.
function figuresOf(block: LearningMaterialBlock): readonly LearningMaterialFigure[] {
  if (block.type === MATERIAL_NODE_TYPE.FIGURE) return [block];
  if (block.type === MATERIAL_LIST_TYPE.BULLET || block.type === MATERIAL_LIST_TYPE.ORDERED) {
    return block.content.flatMap((item) => item.content.flatMap(figuresOf));
  }
  return [];
}

function documentFigures(document: LearningMaterialDocument): readonly LearningMaterialFigure[] {
  return document.content.flatMap(figuresOf);
}

export function countLearningMaterialImages(document: LearningMaterialDocument): number {
  return documentFigures(document).length;
}

export function extractLearningMaterialAssetIds(document: LearningMaterialDocument): string[] {
  return [...new Set(documentFigures(document).map((figure) => figure.assetId))].sort(
    (left, right) => left.localeCompare(right),
  );
}
