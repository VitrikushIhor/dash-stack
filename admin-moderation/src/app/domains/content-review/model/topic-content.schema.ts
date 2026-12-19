import { z } from 'zod'
import { INLINE_MARKS } from './test-content.schema'

/**
 * Runtime schema of `ReviewedLearningTopic.content` (`LearningJSON`, logic map §5): title,
 * description, level and the materials document. Mirrors `LearningTopicDraftContent` and
 * `LearningMaterialDocument` in `backend/src/learning/domain/` and the main app's
 * `frontend/src/entities/learning/model/learning-material-block.schema.ts` (copied, TD-009).
 *
 * Every object is `.strict()`, so the schema is also the allow-list of the materials renderer:
 * paragraphs, headings 1–3, bullet and ordered lists (nested), quotes, figures, hard breaks and
 * the marks bold, italic, underline and link. One difference from the main app: a link `href` is
 * any string here. The backend accepts only http(s) links, but if another value ever arrives the
 * console still shows the topic and renders that text without a link (`safeLinkHref`), instead of
 * hiding the content a moderator has to review.
 */

export const ENGLISH_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const

export const MATERIAL_HEADING_LEVELS = [1, 2, 3] as const

export type MaterialHeadingLevel = (typeof MATERIAL_HEADING_LEVELS)[number]

const markSchema = z.discriminatedUnion('type', [
  z.object({ type: z.enum(INLINE_MARKS) }).strict(),
  z.object({ type: z.literal('link'), href: z.string() }).strict(),
])

const inlineNodeSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('text'),
      text: z.string(),
      marks: z
        .array(markSchema)
        .max(INLINE_MARKS.length + 1)
        .optional(),
    })
    .strict(),
  z.object({ type: z.literal('hardBreak') }).strict(),
])

const materialParagraphSchema = z
  .object({ type: z.literal('paragraph'), content: z.array(inlineNodeSchema) })
  .strict()

export type MaterialInlineNode = z.infer<typeof inlineNodeSchema>
export type MaterialParagraph = z.infer<typeof materialParagraphSchema>

export type MaterialList = {
  type: 'bulletList' | 'orderedList'
  content: { type: 'listItem'; content: (MaterialParagraph | MaterialList)[] }[]
}

const materialListSchema: z.ZodType<MaterialList> = z.lazy(() =>
  z
    .object({
      type: z.enum(['bulletList', 'orderedList']),
      content: z.array(
        z
          .object({
            type: z.literal('listItem'),
            content: z.array(z.union([materialParagraphSchema, materialListSchema])),
          })
          .strict()
      ),
    })
    .strict()
)

const materialBlockSchema = z.union([
  materialParagraphSchema,
  z
    .object({
      type: z.literal('heading'),
      level: z.literal(MATERIAL_HEADING_LEVELS),
      content: z.array(inlineNodeSchema),
    })
    .strict(),
  materialListSchema,
  z.object({ type: z.literal('blockquote'), content: z.array(materialParagraphSchema) }).strict(),
  z.object({ type: z.literal('figure'), assetId: z.string().min(1), caption: z.string() }).strict(),
])

export const materialDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(materialBlockSchema),
  })
  .strict()

export const topicContentSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    englishLevel: z.enum(ENGLISH_LEVELS).nullable(),
    materials: materialDocumentSchema,
  })
  .strict()

export type MaterialBlockNode = z.infer<typeof materialBlockSchema>
export type MaterialDocument = z.infer<typeof materialDocumentSchema>
export type TopicContent = z.infer<typeof topicContentSchema>
