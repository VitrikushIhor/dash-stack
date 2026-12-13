import { z } from 'zod'
import {
  INLINE_MARK,
  LEARNING_DOCUMENT_LIMITS,
  MAX_INLINE_MARKS,
} from './learning-question-constants'

const inlineMarkSchema = z.object({ type: z.enum(INLINE_MARK) }).strict()

const textNodeSchema = z
  .object({
    type: z.literal('text'),
    text: z.string(),
    marks: z.array(inlineMarkSchema).max(MAX_INLINE_MARKS).optional(),
  })
  .strict()
  .superRefine((node, context) => {
    const markTypes = node.marks?.map(({ type }) => type) ?? []
    if (new Set(markTypes).size !== markTypes.length) {
      context.addIssue({
        code: 'custom',
        path: ['marks'],
        message: 'Text node marks must be unique.',
      })
    }
  })

const paragraphSchema = z
  .object({ type: z.literal('paragraph'), content: z.array(textNodeSchema) })
  .strict()

export const documentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(paragraphSchema),
  })
  .strict()
  .superRefine(addDocumentLimitIssues)

const gapNodeSchema = z
  .object({ type: z.literal('gap'), gapId: z.string().min(1) })
  .strict()

const gapPromptInlineNodeSchema = z.discriminatedUnion('type', [
  textNodeSchema,
  gapNodeSchema,
])

const gapPromptParagraphSchema = z
  .object({
    type: z.literal('paragraph'),
    content: z.array(gapPromptInlineNodeSchema),
  })
  .strict()

const gapPromptListItemSchema = z
  .object({
    type: z.literal('listItem'),
    content: z.array(gapPromptParagraphSchema).min(1),
  })
  .strict()

const gapPromptListSchema = z
  .object({
    type: z.enum(['bulletList', 'orderedList']),
    content: z.array(gapPromptListItemSchema).min(1),
  })
  .strict()

const gapPromptBlockSchema = z.discriminatedUnion('type', [
  gapPromptParagraphSchema,
  gapPromptListSchema,
])

export const gapPromptSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(gapPromptBlockSchema),
  })
  .strict()
  .superRefine(addDocumentLimitIssues)

type GapPromptDocument = z.infer<typeof gapPromptSchema>

type GapPromptBlock = GapPromptDocument['content'][number]

// Every document, block, list item, paragraph and inline node counts as one node.

const OWN_NODE_COUNT = 1

function paragraphNodeCount(paragraph: { content: readonly unknown[] }) {
  return OWN_NODE_COUNT + paragraph.content.length
}

function blockNodeCount(block: GapPromptBlock): number {
  if (block.type === 'paragraph') return paragraphNodeCount(block)
  return block.content.reduce(
    (count, item) =>
      count +
      OWN_NODE_COUNT +
      item.content.reduce(
        (paragraphs, paragraph) => paragraphs + paragraphNodeCount(paragraph),
        0
      ),
    OWN_NODE_COUNT
  )
}

function documentNodeCount(document: GapPromptDocument): number {
  return document.content.reduce(
    (count, block) => count + blockNodeCount(block),
    OWN_NODE_COUNT
  )
}

function serializedByteLength(document: GapPromptDocument): number {
  return new TextEncoder().encode(JSON.stringify(document)).byteLength
}

// A plain LearningDocument is structurally a gap prompt without gaps or lists.

function addDocumentLimitIssues(
  document: GapPromptDocument,
  context: z.RefinementCtx
): void {
  // Like the backend, report the node limit first and skip serializing
  // a document that is already rejected.
  if (documentNodeCount(document) > LEARNING_DOCUMENT_LIMITS.MAX_NODES) {
    context.addIssue({
      code: 'custom',
      message: `Learning documents may contain at most ${LEARNING_DOCUMENT_LIMITS.MAX_NODES} nodes.`,
    })
    return
  }
  if (
    serializedByteLength(document) >
    LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES
  )
    context.addIssue({
      code: 'custom',
      message: `Learning documents may not exceed ${LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES} serialized bytes.`,
    })
}

export function gapPromptParagraphs(
  prompt: z.infer<typeof gapPromptSchema>
): z.infer<typeof gapPromptParagraphSchema>[] {
  return prompt.content.flatMap((block) =>
    block.type === 'paragraph'
      ? [block]
      : block.content.flatMap((item) => item.content)
  )
}

export function gapIdsFromDocument(
  prompt: z.infer<typeof gapPromptSchema>
): string[] {
  return gapPromptParagraphs(prompt).flatMap((paragraph) =>
    paragraph.content.flatMap((node) =>
      node.type === 'gap' ? [node.gapId] : []
    )
  )
}

export type LearningDocument = z.infer<typeof documentSchema>

export type LearningTextNode = z.infer<typeof textNodeSchema>

export type LearningInlineMark = z.infer<typeof inlineMarkSchema>

export type GapLearningDocument = z.infer<typeof gapPromptSchema>

export type GapPromptParagraph = z.infer<typeof gapPromptParagraphSchema>
