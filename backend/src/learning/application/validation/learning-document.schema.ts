import z from 'zod';
import { type LearningDocument } from '../../domain/documents/learning-document.types';
import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { DOCUMENT_LIMITS } from './learning-document-limits';
import { isPersistableText } from './is-persistable-text';

export const textNodeSchema = z
  .object({
    type: z.literal('text'),
    text: z.string(),
  })
  .strict();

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

export const gapLearningDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(gapParagraphSchema),
  })
  .strict();

export function parseLearningDocument(
  input: unknown,
  options: { readonly allowGapNodes?: boolean } = {},
): LearningDocument {
  const parse = options.allowGapNodes
    ? gapLearningDocumentSchema.safeParse(input)
    : learningDocumentSchema.safeParse(input);

  if (!parse.success) throw new BadRequestException(LEARNING_ERRORS.INVALID_PARSE_DOCUMENT);

  if (
    parse.data.content.some((paragraph) =>
      paragraph.content.some((node) => node.type === 'text' && !isPersistableText(node.text)),
    )
  ) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  }

  let nodeCount = 1;
  for (const paragraph of parse.data.content) {
    nodeCount += 1 + paragraph.content.length;
    if (nodeCount > DOCUMENT_LIMITS.MAX_NODES) {
      throw new BadRequestException(LEARNING_ERRORS.DOCUMENT_NODE_LIMIT_EXCEEDED);
    }
  }

  const serializedBytes = Buffer.byteLength(JSON.stringify(parse.data), 'utf8');
  if (serializedBytes > DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES) {
    throw new BadRequestException(LEARNING_ERRORS.DOCUMENT_SIZE_LIMIT_EXCEEDED);
  }

  return {
    schemaVersion: parse.data.schemaVersion,
    type: parse.data.type,
    content: parse.data.content,
  };
}
