import type { InlineMarkType } from '../enums/inline-mark';

export const LEARNING_DOCUMENT_NODE_TYPE = {
  PARAGRAPH: 'paragraph',
  GAP: 'gap',
} as const;

export type LearningDocument = {
  readonly schemaVersion: 1;
  readonly type: 'doc';
  readonly content: readonly Paragraph[];
};

export type GapLearningDocument = {
  readonly schemaVersion: 1;
  readonly type: 'doc';
  readonly content: readonly GapPromptBlock[];
};

export type Paragraph = {
  readonly type: 'paragraph';
  readonly content: readonly TextNode[];
};

export type TextNode = {
  readonly type: 'text';
  readonly text: string;
  readonly marks?: readonly LearningInlineMark[];
};

export type LearningInlineMark = {
  readonly type: InlineMarkType;
};

export type GapNode = {
  readonly type: 'gap';
  readonly gapId: string;
};

export type GapPromptInlineNode = TextNode | GapNode;

export type GapPromptParagraph = {
  readonly type: 'paragraph';
  readonly content: readonly GapPromptInlineNode[];
};

export type GapPromptListItem = {
  readonly type: 'listItem';
  readonly content: readonly GapPromptParagraph[];
};

export type GapPromptList = {
  readonly type: 'bulletList' | 'orderedList';
  readonly content: readonly GapPromptListItem[];
};

export type GapPromptBlock = GapPromptParagraph | GapPromptList;
