import { z } from 'zod'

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

const materialInlineNodeSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('text'),
      text: z.string(),
      marks: z.array(materialMarkSchema).max(4).optional(),
    })
    .strict(),
  z.object({ type: z.literal('hardBreak') }).strict(),
])

const materialParagraphSchema = z
  .object({
    type: z.literal('paragraph'),
    content: z.array(materialInlineNodeSchema),
  })
  .strict()

const materialHeadingSchema = z
  .object({
    type: z.literal('heading'),
    level: z.number().int().min(1).max(3),
    content: z.array(materialInlineNodeSchema),
  })
  .strict()

type MaterialList = {
  type: 'bulletList' | 'orderedList'
  content: {
    type: 'listItem'
    content: (z.infer<typeof materialParagraphSchema> | MaterialList)[]
  }[]
}

const materialListSchema: z.ZodType<MaterialList> = z.lazy(() => {
  const listItemSchema = z
    .object({
      type: z.literal('listItem'),
      content: z.array(z.union([materialParagraphSchema, materialListSchema])),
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

const materialBlockSchema = z.union([
  materialParagraphSchema,
  materialHeadingSchema,
  materialListSchema,
  z
    .object({
      type: z.literal('blockquote'),
      content: z.array(materialParagraphSchema),
    })
    .strict(),
  z
    .object({
      type: z.literal('figure'),
      assetId: z.string().min(1).max(128),
      caption: z.string(),
    })
    .strict(),
])

const learningMaterialDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(materialBlockSchema),
  })
  .strict()

export const learningTopicPlayerContentSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    englishLevel: z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).nullable(),
    materials: learningMaterialDocumentSchema,
    exercises: z.array(
      z
        .object({
          testId: z.string().min(1),
          position: z.number().int().nonnegative(),
          title: z.string().nullable(),
          description: z.string().nullable(),
          englishLevel: z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).nullable(),
          versionNumber: z.number().int().positive().nullable(),
          status: z.enum(['AVAILABLE', 'RESTRICTED']),
        })
        .strict()
    ),
  })
  .strict()
  .superRefine((content, context) => {
    content.exercises.forEach((exercise, index) => {
      if (
        exercise.status === 'RESTRICTED' &&
        (exercise.title !== null ||
          exercise.description !== null ||
          exercise.englishLevel !== null ||
          exercise.versionNumber !== null)
      ) {
        context.addIssue({
          code: 'custom',
          path: ['exercises', index],
          message: 'Restricted exercises must not expose content metadata.',
        })
      }
    })
  })

export type LearningTopicPlayerContent = z.infer<
  typeof learningTopicPlayerContentSchema
>
export type LearningTopicPlayerExercise =
  LearningTopicPlayerContent['exercises'][number]
export type LearningMaterialBlock = z.infer<typeof materialBlockSchema>
export type LearningMaterialList = MaterialList
export type LearningMaterialInlineNode = z.infer<
  typeof materialInlineNodeSchema
>
