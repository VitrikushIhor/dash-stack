import type { InlineMarkType } from '../enums/inline-mark';

export const MATERIAL_LINK_MARK = 'link';

export const MATERIAL_HEADING_LEVELS = [1, 2, 3] as const;

export const MATERIAL_LIST_TYPE = {
  BULLET: 'bulletList',
  ORDERED: 'orderedList',
} as const;

export type LearningMaterialDocument = {
  readonly schemaVersion: 1;
  readonly type: 'doc';
  readonly content: readonly LearningMaterialBlock[];
};

export type LearningMaterialMark =
  | { readonly type: InlineMarkType }
  | { readonly type: typeof MATERIAL_LINK_MARK; readonly href: string };

export type LearningMaterialTextNode = {
  readonly type: 'text';
  readonly text: string;
  readonly marks?: readonly LearningMaterialMark[];
};

export type LearningMaterialHardBreak = { readonly type: 'hardBreak' };

export type LearningMaterialInlineNode = LearningMaterialTextNode | LearningMaterialHardBreak;

export type LearningMaterialParagraph = {
  readonly type: 'paragraph';
  readonly content: readonly LearningMaterialInlineNode[];
};

export type LearningMaterialHeading = {
  readonly type: 'heading';
  readonly level: (typeof MATERIAL_HEADING_LEVELS)[number];
  readonly content: readonly LearningMaterialInlineNode[];
};

export type LearningMaterialListItem = {
  readonly type: 'listItem';
  readonly content: readonly (LearningMaterialParagraph | LearningMaterialList)[];
};

export type LearningMaterialList = {
  readonly type: (typeof MATERIAL_LIST_TYPE)[keyof typeof MATERIAL_LIST_TYPE];
  readonly content: readonly LearningMaterialListItem[];
};

export type LearningMaterialBlockquote = {
  readonly type: 'blockquote';
  readonly content: readonly LearningMaterialParagraph[];
};

export type LearningMaterialFigure = {
  readonly type: 'figure';
  readonly assetId: string;
  readonly caption: string;
};

export type LearningMaterialBlock =
  | LearningMaterialParagraph
  | LearningMaterialHeading
  | LearningMaterialList
  | LearningMaterialBlockquote
  | LearningMaterialFigure;
