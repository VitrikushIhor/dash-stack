export type LearningMaterialDocument = {
  readonly schemaVersion: 1;
  readonly type: 'doc';
  readonly content: readonly LearningMaterialBlock[];
};

export type LearningMaterialMark =
  | { readonly type: 'bold' }
  | { readonly type: 'italic' }
  | { readonly type: 'underline' }
  | { readonly type: 'link'; readonly href: string };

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
  readonly level: 1 | 2 | 3;
  readonly content: readonly LearningMaterialInlineNode[];
};

export type LearningMaterialListItem = {
  readonly type: 'listItem';
  readonly content: readonly (LearningMaterialParagraph | LearningMaterialList)[];
};

export type LearningMaterialList =
  | { readonly type: 'bulletList'; readonly content: readonly LearningMaterialListItem[] }
  | { readonly type: 'orderedList'; readonly content: readonly LearningMaterialListItem[] };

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
