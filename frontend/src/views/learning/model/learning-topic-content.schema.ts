import { z } from 'zod'
import { LEARNING_ENGLISH_LEVELS } from './learning-english-level'
import { TOPIC_EXERCISE_STATUSES } from './learning-topic-exercise'

export const MAX_TOPIC_MATERIAL_IMAGE_INSERTIONS = 50

function isHttpUrl(value: string): boolean {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol)
  } catch {
    return false
  }
}

const materialMarkSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bold') }).strict(),
  z.object({ type: z.literal('italic') }).strict(),
  z.object({ type: z.literal('underline') }).strict(),
  z
    .object({ type: z.literal('link'), href: z.string().url() })
    .strict()
    .refine((mark) => isHttpUrl(mark.href)),
])

const inlineNodeSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('text'),
      text: z
        .string()
        .refine((text) => !/[\r\n\u0085\u2028\u2029]/u.test(text)),
      marks: z.array(materialMarkSchema).max(4).optional(),
    })
    .strict(),
  z.object({ type: z.literal('hardBreak') }).strict(),
])

const paragraphSchema = z
  .object({ type: z.literal('paragraph'), content: z.array(inlineNodeSchema) })
  .strict()

const headingSchema = z
  .object({
    type: z.literal('heading'),
    level: z.number().int().min(1).max(3),
    content: z.array(inlineNodeSchema),
  })
  .strict()

type MaterialList = {
  type: 'bulletList' | 'orderedList'
  content: {
    type: 'listItem'
    content: (z.infer<typeof paragraphSchema> | MaterialList)[]
  }[]
}

const materialListSchema: z.ZodType<MaterialList> = z.lazy(() => {
  const listItemSchema = z
    .object({
      type: z.literal('listItem'),
      content: z.array(z.union([paragraphSchema, materialListSchema])),
    })
    .strict()
  return z.discriminatedUnion('type', [
    z
      .object({
        type: z.literal('bulletList'),
        content: z.array(listItemSchema),
      })
      .strict(),
    z
      .object({
        type: z.literal('orderedList'),
        content: z.array(listItemSchema),
      })
      .strict(),
  ])
})

const blockquoteSchema = z
  .object({ type: z.literal('blockquote'), content: z.array(paragraphSchema) })
  .strict()

const figureSchema = z
  .object({
    type: z.literal('figure'),
    assetId: z.string().min(1).max(128),
    caption: z.string(),
  })
  .strict()

const materialBlockSchema = z.union([
  paragraphSchema,
  headingSchema,
  materialListSchema,
  blockquoteSchema,
  figureSchema,
])

export const learningMaterialDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(materialBlockSchema),
  })
  .strict()
  .superRefine((document, context) => {
    const imageCount = document.content.filter(
      (block) => block.type === 'figure'
    ).length
    if (imageCount > MAX_TOPIC_MATERIAL_IMAGE_INSERTIONS) {
      context.addIssue({
        code: 'custom',
        message: 'Learning topic materials exceed the image insertion limit',
        path: ['content'],
      })
    }
  })

export const learningTopicDraftContentSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    englishLevel: z.enum(LEARNING_ENGLISH_LEVELS).nullable(),
    materials: learningMaterialDocumentSchema,
  })
  .strict()

export const learningTopicDraftSchema = z
  .object({
    topicId: z.string().min(1),
    revision: z.number().int().nonnegative(),
    accessRevision: z.number().int().nonnegative(),
    content: learningTopicDraftContentSchema,
    exercises: z.array(
      z
        .object({
          testId: z.string().min(1),
          title: z.string().nullable(),
          draftPosition: z.number().int().nonnegative().nullable(),
          publishedPosition: z.number().int().nonnegative().nullable(),
          status: z.enum(TOPIC_EXERCISE_STATUSES),
        })
        .strict()
    ),
  })
  .strict()

export type LearningTopicDraftContent = z.infer<
  typeof learningTopicDraftContentSchema
>
export type LearningTopicDraft = z.infer<typeof learningTopicDraftSchema>
export type LearningMaterialDocument = z.infer<
  typeof learningMaterialDocumentSchema
>
export type LearningMaterialBlock = z.infer<typeof materialBlockSchema>
export type LearningMaterialInlineNode = z.infer<typeof inlineNodeSchema>
