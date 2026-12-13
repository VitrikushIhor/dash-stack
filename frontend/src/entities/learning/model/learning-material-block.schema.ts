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

export type LearningMaterialList = {
  type: 'bulletList' | 'orderedList'
  content: {
    type: 'listItem'
    content: (
      | {
          type: 'paragraph'
          content: LearningMaterialInlineNodeShape[]
        }
      | LearningMaterialList
    )[]
  }[]
}

type LearningMaterialInlineNodeShape =
  | {
      type: 'text'
      text: string
      marks?: z.infer<typeof materialMarkSchema>[] | undefined
    }
  | { type: 'hardBreak' }

export function createLearningMaterialBlockSchema(
  textSchema: z.ZodType<string>
) {
  const inlineNodeSchema = z.discriminatedUnion('type', [
    z
      .object({
        type: z.literal('text'),
        text: textSchema,
        marks: z.array(materialMarkSchema).max(4).optional(),
      })
      .strict(),
    z.object({ type: z.literal('hardBreak') }).strict(),
  ])

  const paragraphSchema = z
    .object({
      type: z.literal('paragraph'),
      content: z.array(inlineNodeSchema),
    })
    .strict()

  const headingSchema = z
    .object({
      type: z.literal('heading'),
      level: z.number().int().min(1).max(3),
      content: z.array(inlineNodeSchema),
    })
    .strict()

  const materialListSchema: z.ZodType<LearningMaterialList> = z.lazy(() => {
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

  return z.union([
    paragraphSchema,
    headingSchema,
    materialListSchema,
    z
      .object({
        type: z.literal('blockquote'),
        content: z.array(paragraphSchema),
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
}

export type LearningMaterialBlock = z.infer<
  ReturnType<typeof createLearningMaterialBlockSchema>
>
export type LearningMaterialInlineNode = LearningMaterialInlineNodeShape
