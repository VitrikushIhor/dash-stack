import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  type LearningMaterialBlock,
  type LearningMaterialDocument,
  type LearningMaterialInlineNode,
  type LearningMaterialList,
  type LearningMaterialListItem,
  type LearningMaterialMark,
  MATERIAL_HEADING_LEVELS,
  MATERIAL_LINK_MARK,
  MATERIAL_LIST_TYPE,
  MATERIAL_NODE_TYPE,
} from '../../domain/documents/learning-material-document.types';
import { countTextGraphemes } from '../../domain/documents/count-text-graphemes';
import { countLearningMaterialImages } from '../../domain/documents/learning-material-document-assets';
import { LEARNING_TOPIC_CONTENT_LIMITS } from '../../domain/topics/learning-topic-content-limits';
import { INLINE_MARK, MAX_INLINE_MARKS } from '../../domain/enums/inline-mark';
import { DOCUMENT_LIMITS } from './learning-document-limits';
import { isPersistableText } from './is-persistable-text';

const ALLOWED_LINK_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:']);
// Line breaks must be explicit hardBreak nodes, never characters inside text.
const LINE_TERMINATOR_PATTERN = /[\r\n\u0085\u2028\u2029]/u;
const LIST_TYPES: ReadonlySet<unknown> = new Set(Object.values(MATERIAL_LIST_TYPE));
const MAX_MATERIAL_MARKS = MAX_INLINE_MARKS + 1;
const BLOCK_SEPARATOR = '\n';
const HARD_BREAK_TEXT = '\n';

function isAllowedLinkUrl(href: string): boolean {
  if (!URL.canParse(href)) return false;
  return ALLOWED_LINK_PROTOCOLS.has(new URL(href).protocol);
}

const inlineMarkSchema = z.object({ type: z.enum(INLINE_MARK) }).strict();
const linkMarkSchema = z
  .object({
    type: z.literal(MATERIAL_LINK_MARK),
    href: z
      .string()
      .max(DOCUMENT_LIMITS.MAX_LINK_URL_LENGTH)
      .refine(isAllowedLinkUrl)
      .refine(isPersistableText),
  })
  .strict();
const markSchema: z.ZodType<LearningMaterialMark> = z.union([inlineMarkSchema, linkMarkSchema]);

const marksSchema = z
  .array(markSchema)
  .max(MAX_MATERIAL_MARKS)
  .refine((marks) => new Set(marks.map((mark) => mark.type)).size === marks.length);

const textNodeSchema = z
  .object({
    type: z.literal(MATERIAL_NODE_TYPE.TEXT),
    text: z.string().refine((text) => !LINE_TERMINATOR_PATTERN.test(text)),
    marks: marksSchema.optional(),
  })
  .strict();
const hardBreakSchema = z.object({ type: z.literal(MATERIAL_NODE_TYPE.HARD_BREAK) }).strict();
const inlineNodeSchema = z.discriminatedUnion('type', [textNodeSchema, hardBreakSchema]);

const paragraphSchema = z
  .object({ type: z.literal(MATERIAL_NODE_TYPE.PARAGRAPH), content: z.array(inlineNodeSchema) })
  .strict();
const headingSchema = z
  .object({
    type: z.literal(MATERIAL_NODE_TYPE.HEADING),
    level: z.literal(MATERIAL_HEADING_LEVELS),
    content: z.array(inlineNodeSchema),
  })
  .strict();
const listSchema: z.ZodType<LearningMaterialList> = z.lazy(() => {
  const listItemSchema: z.ZodType<LearningMaterialListItem> = z
    .object({
      type: z.literal(MATERIAL_NODE_TYPE.LIST_ITEM),
      // Like the editor, a list item starts with a paragraph.
      content: z.tuple([paragraphSchema]).rest(z.union([paragraphSchema, listSchema])),
    })
    .strict();
  return z
    .object({ type: z.enum(MATERIAL_LIST_TYPE), content: z.array(listItemSchema).min(1) })
    .strict();
});
const blockquoteSchema = z
  .object({ type: z.literal(MATERIAL_NODE_TYPE.BLOCKQUOTE), content: z.array(paragraphSchema) })
  .strict();
const figureSchema = z
  .object({
    type: z.literal(MATERIAL_NODE_TYPE.FIGURE),
    assetId: z.string().min(1).max(DOCUMENT_LIMITS.MAX_ASSET_ID_LENGTH),
    caption: z
      .string()
      .refine(
        (caption) =>
          countTextGraphemes(caption) <= LEARNING_TOPIC_CONTENT_LIMITS.IMAGE_CAPTION_GRAPHEMES,
      ),
  })
  .strict();
const blockSchema: z.ZodType<LearningMaterialBlock> = z.union([
  paragraphSchema,
  headingSchema,
  listSchema,
  blockquoteSchema,
  figureSchema,
]);

const materialDocumentSchema: z.ZodType<LearningMaterialDocument> = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal(MATERIAL_NODE_TYPE.DOC),
    content: z.array(blockSchema),
  })
  .strict();

type BudgetNode = { readonly value: unknown; readonly depth: number; readonly listDepth: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function markVisited(visited: WeakSet<object>, value: object): void {
  if (visited.has(value)) throw new BadRequestException(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);
  visited.add(value);
}

function assertWithinDepth(depth: number, listDepth: number): void {
  if (depth > DOCUMENT_LIMITS.MAX_DEPTH || listDepth > DOCUMENT_LIMITS.MAX_LIST_DEPTH) {
    throw new BadRequestException(LEARNING_ERRORS.DOCUMENT_DEPTH_LIMIT_EXCEEDED);
  }
}

// Walks the raw input iteratively so deep, cyclic or node-heavy input is
// rejected before zod recurses into it. Runs after the size check, which
// bounds how many values the walk can visit.
function assertDocumentBudgets(input: unknown): void {
  const stack: BudgetNode[] = [{ value: input, depth: 0, listDepth: 0 }];
  const visited = new WeakSet<object>();
  let nodeCount = 0;
  for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
    const { value, depth, listDepth } = current;
    if (Array.isArray(value)) {
      markVisited(visited, value);
      for (const child of value) stack.push({ value: child, depth, listDepth });
    } else if (isRecord(value)) {
      nodeCount += 1;
      if (nodeCount > DOCUMENT_LIMITS.MAX_NODES) {
        throw new BadRequestException(LEARNING_ERRORS.DOCUMENT_NODE_LIMIT_EXCEEDED);
      }
      markVisited(visited, value);
      const childListDepth = listDepth + Number(LIST_TYPES.has(value.type));
      assertWithinDepth(depth, childListDepth);
      for (const child of Object.values(value)) {
        stack.push({ value: child, depth: depth + 1, listDepth: childListDepth });
      }
    }
  }
}

// Recursion is bounded: assertDocumentBudgets already enforced MAX_DEPTH.
function inlineNodesOf(block: LearningMaterialBlock): readonly LearningMaterialInlineNode[] {
  if (block.type === MATERIAL_NODE_TYPE.PARAGRAPH || block.type === MATERIAL_NODE_TYPE.HEADING)
    return block.content;
  if (block.type === MATERIAL_NODE_TYPE.BLOCKQUOTE)
    return block.content.flatMap((paragraph) => paragraph.content);
  if (block.type === MATERIAL_NODE_TYPE.FIGURE) return [];
  return block.content.flatMap((item) =>
    item.content.flatMap((child) =>
      child.type === MATERIAL_NODE_TYPE.PARAGRAPH ? child.content : inlineNodesOf(child),
    ),
  );
}

function textValuesOf(block: LearningMaterialBlock): readonly string[] {
  if (block.type === MATERIAL_NODE_TYPE.FIGURE) return [block.caption];
  return inlineNodesOf(block).flatMap((node) =>
    node.type === MATERIAL_NODE_TYPE.TEXT ? [node.text] : [],
  );
}

function assertPersistableDocumentText(document: LearningMaterialDocument): void {
  const hasUnsupportedText = document.content
    .flatMap(textValuesOf)
    .some((text) => !isPersistableText(text));
  if (hasUnsupportedText) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  }
}

function renderInlineText(nodes: readonly LearningMaterialInlineNode[]): string {
  return nodes
    .map((node) => (node.type === MATERIAL_NODE_TYPE.TEXT ? node.text : HARD_BREAK_TEXT))
    .join('');
}

function renderListItem(item: LearningMaterialListItem): string {
  return item.content
    .map((child) =>
      child.type === MATERIAL_NODE_TYPE.PARAGRAPH
        ? renderInlineText(child.content)
        : renderBlocks([child]),
    )
    .join(BLOCK_SEPARATOR);
}

function renderBlock(block: LearningMaterialBlock): string {
  if (block.type === MATERIAL_NODE_TYPE.PARAGRAPH || block.type === MATERIAL_NODE_TYPE.HEADING) {
    return renderInlineText(block.content);
  }
  if (block.type === MATERIAL_NODE_TYPE.BLOCKQUOTE) return renderBlocks(block.content);
  if (block.type === MATERIAL_NODE_TYPE.FIGURE) return block.caption;
  return block.content.map(renderListItem).join(BLOCK_SEPARATOR);
}

function renderBlocks(blocks: readonly LearningMaterialBlock[]): string {
  return blocks.map(renderBlock).join(BLOCK_SEPARATOR);
}

export function extractLearningMaterialText(document: LearningMaterialDocument): string {
  return renderBlocks(document.content);
}

export function countLearningMaterialGraphemes(document: LearningMaterialDocument): number {
  return countTextGraphemes(extractLearningMaterialText(document));
}

function serializeDocument(input: unknown): string {
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(input);
  } catch {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);
  }
  if (serialized === undefined) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);
  }
  return serialized;
}

export function parseLearningMaterialDocument(input: unknown): LearningMaterialDocument {
  const serialized = serializeDocument(input);
  if (Buffer.byteLength(serialized, 'utf8') > DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES) {
    throw new BadRequestException(LEARNING_ERRORS.DOCUMENT_SIZE_LIMIT_EXCEEDED);
  }
  assertDocumentBudgets(input);

  const parsed = materialDocumentSchema.safeParse(input);
  if (!parsed.success) throw new BadRequestException(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);
  assertPersistableDocumentText(parsed.data);
  if (
    countLearningMaterialImages(parsed.data) >
    LEARNING_TOPIC_CONTENT_LIMITS.MATERIAL_IMAGE_INSERTIONS
  ) {
    throw new BadRequestException(LEARNING_ERRORS.TOPIC_MATERIAL_IMAGE_LIMIT_EXCEEDED);
  }
  return parsed.data;
}
