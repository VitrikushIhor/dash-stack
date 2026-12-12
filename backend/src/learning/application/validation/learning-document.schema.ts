import z from 'zod';
import {
  type GapLearningDocument,
  type LearningDocument,
} from '../../domain/documents/learning-document.types';
import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { INLINE_MARK, MAX_INLINE_MARKS } from '../../domain/enums/inline-mark';
import { DOCUMENT_LIMITS } from './learning-document-limits';
import { isPersistableText } from './is-persistable-text';

export const textNodeSchema = z
  .object({
    type: z.literal('text'),
    text: z.string(),
    marks: z
      .array(z.object({ type: z.enum(INLINE_MARK) }).strict())
      .max(MAX_INLINE_MARKS)
      .optional(),
  })
  .strict()
  .superRefine((node, context) => {
    const markTypes = node.marks?.map(({ type }) => type) ?? [];
    if (new Set(markTypes).size !== markTypes.length) {
      context.addIssue({
        code: 'custom',
        path: ['marks'],
        message: 'Text node marks must be unique.',
      });
    }
  });

export const gapNodeSchema = z
  .object({
    type: z.literal('gap'),
    gapId: z.string().refine((gapId) => gapId.trim().length > 0),
  })
  .strict();

const documentInlineNodeSchema = z.discriminatedUnion('type', [textNodeSchema, gapNodeSchema]);

export const paragraphSchema = z
  .object({
    type: z.literal('paragraph'),
    content: z.array(textNodeSchema),
  })
  .strict();

export const learningDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(paragraphSchema),
  })
  .strict();

const gapParagraphSchema = z
  .object({
    type: z.literal('paragraph'),
    content: z.array(documentInlineNodeSchema),
  })
  .strict();

const gapListItemSchema = z
  .object({
    type: z.literal('listItem'),
    content: z.array(gapParagraphSchema).min(1),
  })
  .strict();

const gapListSchema = z
  .object({
    type: z.enum(['bulletList', 'orderedList']),
    content: z.array(gapListItemSchema).min(1),
  })
  .strict();

const gapPromptBlockSchema = z.discriminatedUnion('type', [gapParagraphSchema, gapListSchema]);

export const gapLearningDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(gapPromptBlockSchema),
  })
  .strict();

export function parseLearningDocument(
  input: unknown,
  options: { readonly allowGapNodes: true },
): GapLearningDocument;
export function parseLearningDocument(
  input: unknown,
  options?: { readonly allowGapNodes?: false },
): LearningDocument;
export function parseLearningDocument(
  input: unknown,
  options: { readonly allowGapNodes?: boolean } = {},
): LearningDocument | GapLearningDocument {
  const parse = options.allowGapNodes
    ? gapLearningDocumentSchema.safeParse(input)
    : learningDocumentSchema.safeParse(input);

  if (!parse.success) throw new BadRequestException(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);

  const paragraphs = options.allowGapNodes
    ? parse.data.content.flatMap((block) =>
        block.type === 'paragraph' ? [block] : block.content.flatMap((item) => item.content),
      )
    : parse.data.content;
  if (
    paragraphs.some((paragraph) =>
      paragraph.content.some((node) => node.type === 'text' && !isPersistableText(node.text)),
    )
  ) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  }

  let nodeCount = 1;
  for (const block of parse.data.content) {
    if (block.type === 'paragraph') {
      nodeCount += 1 + block.content.length;
    } else {
      nodeCount += 1;
      for (const item of block.content) {
        nodeCount += 1;
        for (const paragraph of item.content) {
          nodeCount += 1 + paragraph.content.length;
        }
      }
    }
    if (nodeCount > DOCUMENT_LIMITS.MAX_NODES) {
      throw new BadRequestException(LEARNING_ERRORS.DOCUMENT_NODE_LIMIT_EXCEEDED);
    }
  }

  const serializedBytes = Buffer.byteLength(JSON.stringify(parse.data), 'utf8');
  if (serializedBytes > DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES) {
    throw new BadRequestException(LEARNING_ERRORS.DOCUMENT_SIZE_LIMIT_EXCEEDED);
  }

  return parse.data;
}
