import { z } from 'zod'

/**
 * Runtime schema of `ReviewedLearningTest.content` (`LearningJSON`, logic map §4): the published
 * test version with solutions and explanations. Mirrors `PublishedLearningTestContent` in
 * `backend/src/learning/domain/tests/learning-test-content.types.ts` and the main app's
 * `frontend/src/entities/learning/model/learning-question.schema.ts` (copied, TD-009).
 *
 * Every object is `.strict()`, so the schema is also the rich-text allow-list: documents contain
 * only paragraphs of text with bold, italic and underline marks, plus gaps and bullet or ordered
 * lists in gap prompts, exactly what the main app renders. Unknown node types or marks fail.
 */

export const INLINE_MARKS = ['bold', 'italic', 'underline'] as const

export type InlineMark = (typeof INLINE_MARKS)[number]

export const QUESTION_KINDS = [
  'SINGLE_CHOICE',
  'MULTIPLE_CHOICE',
  'TEXT',
  'GAPS',
  'MATCHING',
] as const

export type QuestionKind = (typeof QUESTION_KINDS)[number]

const id = z.string().min(1)

const textNodeSchema = z
  .object({
    type: z.literal('text'),
    text: z.string(),
    marks: z
      .array(z.object({ type: z.enum(INLINE_MARKS) }).strict())
      .max(INLINE_MARKS.length)
      .optional(),
  })
  .strict()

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

const gapNodeSchema = z.object({ type: z.literal('gap'), gapId: id }).strict()

const gapParagraphSchema = z
  .object({
    type: z.literal('paragraph'),
    content: z.array(z.discriminatedUnion('type', [textNodeSchema, gapNodeSchema])),
  })
  .strict()

const gapListSchema = z
  .object({
    type: z.enum(['bulletList', 'orderedList']),
    content: z
      .array(
        z
          .object({ type: z.literal('listItem'), content: z.array(gapParagraphSchema).min(1) })
          .strict()
      )
      .min(1),
  })
  .strict()

export const gapDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(z.discriminatedUnion('type', [gapParagraphSchema, gapListSchema])),
  })
  .strict()

const optionSchema = z.object({ optionId: id, label: documentSchema }).strict()

const singleChoiceSchema = z
  .object({
    questionId: id,
    kind: z.literal('SINGLE_CHOICE'),
    prompt: documentSchema,
    options: z.array(optionSchema),
    solution: z.object({ correctOptionId: id.nullable() }).strict(),
    explanation: documentSchema,
  })
  .strict()

const multipleChoiceSchema = z
  .object({
    questionId: id,
    kind: z.literal('MULTIPLE_CHOICE'),
    prompt: documentSchema,
    configuration: z.object({ options: z.array(optionSchema) }).strict(),
    solution: z.object({ correctOptionIds: z.array(id) }).strict(),
    explanation: documentSchema,
  })
  .strict()

const textQuestionSchema = z
  .object({
    questionId: id,
    kind: z.literal('TEXT'),
    prompt: documentSchema,
    configuration: z.object({}).strict(),
    solution: z.object({ acceptedAnswers: z.array(z.string()) }).strict(),
    explanation: documentSchema,
  })
  .strict()

const gapDefinitionSchema = z.discriminatedUnion('mode', [
  z.object({ gapId: id, mode: z.literal('TEXT') }).strict(),
  z.object({ gapId: id, mode: z.literal('SELECT'), options: z.array(optionSchema) }).strict(),
])

const gapSolutionSchema = z.discriminatedUnion('mode', [
  z.object({ gapId: id, mode: z.literal('TEXT'), acceptedAnswers: z.array(z.string()) }).strict(),
  z.object({ gapId: id, mode: z.literal('SELECT'), correctOptionId: id.nullable() }).strict(),
])

const gapsQuestionSchema = z
  .object({
    questionId: id,
    kind: z.literal('GAPS'),
    prompt: gapDocumentSchema,
    configuration: z.object({ gaps: z.array(gapDefinitionSchema) }).strict(),
    solution: z.object({ gaps: z.array(gapSolutionSchema) }).strict(),
    explanation: documentSchema,
  })
  .strict()

const matchingElementSchema = z.object({ elementId: id, label: documentSchema }).strict()

const matchingQuestionSchema = z
  .object({
    questionId: id,
    kind: z.literal('MATCHING'),
    prompt: documentSchema,
    configuration: z
      .object({ left: z.array(matchingElementSchema), right: z.array(matchingElementSchema) })
      .strict(),
    solution: z.object({ pairs: z.array(z.object({ leftId: id, rightId: id }).strict()) }).strict(),
    explanation: documentSchema,
  })
  .strict()

export const questionSchema = z.discriminatedUnion('kind', [
  singleChoiceSchema,
  multipleChoiceSchema,
  textQuestionSchema,
  gapsQuestionSchema,
  matchingQuestionSchema,
])

const groupSchema = z
  .object({
    groupId: id,
    title: z.string(),
    instruction: documentSchema,
    material: documentSchema,
    questions: z.array(questionSchema),
  })
  .strict()

export const testContentSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    groups: z.array(groupSchema),
  })
  .strict()

export type LearningDocument = z.infer<typeof documentSchema>
export type GapDocument = z.infer<typeof gapDocumentSchema>
export type TextNode = z.infer<typeof textNodeSchema>
export type ReviewOption = z.infer<typeof optionSchema>
export type ReviewQuestion = z.infer<typeof questionSchema>
export type ReviewGroup = z.infer<typeof groupSchema>
export type TestContent = z.infer<typeof testContentSchema>
export type SingleChoiceQuestion = z.infer<typeof singleChoiceSchema>
export type MultipleChoiceQuestion = z.infer<typeof multipleChoiceSchema>
export type TextQuestion = z.infer<typeof textQuestionSchema>
export type GapsQuestion = z.infer<typeof gapsQuestionSchema>
export type MatchingQuestion = z.infer<typeof matchingQuestionSchema>
