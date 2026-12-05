import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type {
  LearningMaterialBlock,
  LearningMaterialDocument,
  LearningMaterialHeading,
  LearningMaterialList,
  LearningMaterialListItem,
  LearningMaterialMark,
} from '../../domain/documents/learning-material-document.types';
import { countTextGraphemes } from '../../domain/documents/count-text-graphemes';
import { DOCUMENT_LIMITS } from './learning-document-limits';
import { isPersistableText } from './is-persistable-text';
import { LEARNING_TOPIC_CONTENT_LIMITS } from '../../domain/topics/learning-topic-content-limits';
import { countLearningMaterialImages } from '../../domain/documents/learning-material-document-assets';

const markSchema: z.ZodType<LearningMaterialMark> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bold') }).strict(),
  z.object({ type: z.literal('italic') }).strict(),
  z.object({ type: z.literal('underline') }).strict(),
  z
    .object({
      type: z.literal('link'),
      href: z.string().max(DOCUMENT_LIMITS.MAX_LINK_URL_LENGTH),
    })
    .strict()
    .superRefine((mark, context) => {
      let url: URL;
      try {
        url = new URL(mark.href);
      } catch {
        context.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid link URL' });
        return;
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        context.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid link URL protocol' });
      }
    }),
]);

const marksSchema = z
  .array(markSchema)
  .max(4)
  .refine((marks) => new Set(marks.map((mark) => mark.type)).size === marks.length);

const textNodeSchema = z
  .object({
    type: z.literal('text'),
    text: z.string().refine((text) => !/[\r\n\u0085\u2028\u2029]/u.test(text)),
    marks: marksSchema.optional(),
  })
  .strict();
const hardBreakSchema = z.object({ type: z.literal('hardBreak') }).strict();
const inlineNodeSchema = z.discriminatedUnion('type', [textNodeSchema, hardBreakSchema]);

const paragraphSchema = z
  .object({ type: z.literal('paragraph'), content: z.array(inlineNodeSchema) })
  .strict();
const headingSchema: z.ZodType<LearningMaterialHeading> = z
  .object({
    type: z.literal('heading'),
    level: z
      .number()
      .refine((level): level is 1 | 2 | 3 => Number.isInteger(level) && level >= 1 && level <= 3),
    content: z.array(inlineNodeSchema),
  })
  .strict();
const listSchema: z.ZodType<LearningMaterialList> = z.lazy(() => {
  const listItemSchema: z.ZodType<LearningMaterialListItem> = z
    .object({
      type: z.literal('listItem'),
      content: z.array(z.union([paragraphSchema, listSchema])),
    })
    .strict();
  return z.union([
    z.object({ type: z.literal('bulletList'), content: z.array(listItemSchema) }).strict(),
    z.object({ type: z.literal('orderedList'), content: z.array(listItemSchema) }).strict(),
  ]);
});
const blockquoteSchema = z
  .object({ type: z.literal('blockquote'), content: z.array(paragraphSchema) })
  .strict();
const figureSchema = z
  .object({
    type: z.literal('figure'),
    assetId: z.string().min(1).max(128),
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
    type: z.literal('doc'),
    content: z.array(blockSchema),
  })
  .strict();

type BudgetNode = { readonly value: unknown; readonly depth: number; readonly listDepth: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertDocumentBudgets(input: unknown): void {
  const stack: BudgetNode[] = [{ value: input, depth: 0, listDepth: 0 }];
  const visited = new WeakSet<object>();
  let nodeCount = 0;
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (Array.isArray(current.value)) {
      if (visited.has(current.value)) {
        throw new BadRequestException(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);
      }
      visited.add(current.value);
      for (const child of current.value) {
        stack.push({ value: child, depth: current.depth, listDepth: current.listDepth });
      }
      continue;
    }
    if (typeof current.value !== 'object' || current.value === null) continue;

    nodeCount += 1;
    if (nodeCount > DOCUMENT_LIMITS.MAX_NODES) {
      throw new BadRequestException(LEARNING_ERRORS.DOCUMENT_NODE_LIMIT_EXCEEDED);
    }

    if (!isRecord(current.value)) continue;
    if (visited.has(current.value)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);
    }
    visited.add(current.value);
    const value = current.value;
    const isList = value.type === 'bulletList' || value.type === 'orderedList';
    const listDepth = current.listDepth + Number(isList);
    if (current.depth > DOCUMENT_LIMITS.MAX_DEPTH || listDepth > DOCUMENT_LIMITS.MAX_LIST_DEPTH) {
      throw new BadRequestException(LEARNING_ERRORS.DOCUMENT_DEPTH_LIMIT_EXCEEDED);
    }

    for (const child of Object.values(value)) {
      stack.push({ value: child, depth: current.depth + 1, listDepth });
    }
  }
}

function assertPersistableDocumentText(document: LearningMaterialDocument): void {
  const stack: unknown[] = [document];
  while (stack.length > 0) {
    const value = stack.pop();
    if (Array.isArray(value)) {
      stack.push(...value);
    } else if (isRecord(value)) {
      const record = value;
      if (
        record.type === 'text' &&
        typeof record.text === 'string' &&
        !isPersistableText(record.text)
      ) {
        throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
      }
      if (
        record.type === 'figure' &&
        typeof record.caption === 'string' &&
        !isPersistableText(record.caption)
      ) {
        throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
      }
      stack.push(...Object.values(record));
    }
  }
}

function renderInlineText(
  nodes: readonly { readonly type: string; readonly text?: string }[],
): string {
  return nodes.map((node) => (node.type === 'text' ? (node.text ?? '') : '\n')).join('');
}

function renderBlocks(blocks: readonly LearningMaterialBlock[]): string {
  return blocks
    .map((block) => {
      if (block.type === 'paragraph' || block.type === 'heading') {
        return renderInlineText(block.content);
      }
      if (block.type === 'figure') return block.caption;
      if (block.type === 'blockquote') return renderBlocks(block.content);
      return block.content
        .map((item) =>
          item.content
            .map((child) =>
              child.type === 'paragraph' ? renderInlineText(child.content) : renderBlocks([child]),
            )
            .join('\n'),
        )
        .join('\n');
    })
    .join('\n');
}

export function extractLearningMaterialText(document: LearningMaterialDocument): string {
  return renderBlocks(document.content);
}

export function countLearningMaterialGraphemes(document: LearningMaterialDocument): number {
  return countTextGraphemes(extractLearningMaterialText(document));
}

export function parseLearningMaterialDocument(input: unknown): LearningMaterialDocument {
  assertDocumentBudgets(input);
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(input);
  } catch {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);
  }
  if (serialized === undefined) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);
  }
  if (Buffer.byteLength(serialized, 'utf8') > DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES) {
    throw new BadRequestException(LEARNING_ERRORS.DOCUMENT_SIZE_LIMIT_EXCEEDED);
  }

  const parsed = materialDocumentSchema.safeParse(input);
  if (!parsed.success) throw new BadRequestException(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);
  assertPersistableDocumentText(parsed.data);
  const imageCount = countLearningMaterialImages(parsed.data);
  if (imageCount > LEARNING_TOPIC_CONTENT_LIMITS.MATERIAL_IMAGE_INSERTIONS) {
    throw new BadRequestException(LEARNING_ERRORS.TOPIC_MATERIAL_IMAGE_LIMIT_EXCEEDED);
  }
  return parsed.data;
}
