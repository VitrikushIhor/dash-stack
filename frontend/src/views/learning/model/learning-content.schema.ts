import { z } from 'zod'
import {
  MAX_TEXT_ANSWER_ALTERNATIVES,
  MAX_TEXT_ANSWER_GRAPHEMES,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
} from './learning-text-answer'

const inlineMarkSchema = z
  .object({ type: z.enum(['bold', 'italic', 'underline']) })
  .strict()
const textNodeSchema = z
  .object({
    type: z.literal('text'),
    text: z.string(),
    marks: z.array(inlineMarkSchema).max(3).optional(),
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
const documentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(paragraphSchema),
  })
  .strict()

const learningOptionSchema = z
  .object({
    optionId: z.string().min(1),
    label: documentSchema,
  })
  .strict()

const textAlternativeSchema = z.string().superRefine((answer, context) => {
  if (!isPersistableTextAnswer(answer)) {
    context.addIssue({
      code: 'custom',
      message: 'Text answers contain unsupported Unicode characters.',
    })
  }
  if (countTextAnswerGraphemes(answer) > MAX_TEXT_ANSWER_GRAPHEMES) {
    context.addIssue({
      code: 'custom',
      message: `Text answers must be ${MAX_TEXT_ANSWER_GRAPHEMES} graphemes or fewer.`,
    })
  }
})

const singleChoiceQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal('SINGLE_CHOICE'),
    prompt: documentSchema,
    options: z.array(learningOptionSchema).max(10),
    solution: z
      .object({ correctOptionId: z.string().min(1).nullable() })
      .strict(),
    explanation: documentSchema,
  })
  .strict()

const textQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal('TEXT'),
    prompt: documentSchema,
    configuration: z.object({}).strict(),
    solution: z
      .object({
        acceptedAnswers: z
          .array(textAlternativeSchema)
          .max(MAX_TEXT_ANSWER_ALTERNATIVES),
      })
      .strict(),
    explanation: documentSchema,
  })
  .strict()

export const learningQuestionSchema = z.discriminatedUnion('kind', [
  singleChoiceQuestionSchema,
  textQuestionSchema,
])

export const learningGroupSchema = z
  .object({
    groupId: z.string().min(1),
    title: z.string(),
    instruction: documentSchema,
    material: documentSchema,
    questions: z.array(learningQuestionSchema).max(100),
  })
  .strict()

export const learningDraftSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    groups: z.array(learningGroupSchema).max(20),
  })
  .strict()
  .superRefine((draft, context) => {
    const questions = draft.groups.flatMap((group) => group.questions)
    if (
      questions.length > 100 ||
      new Set(draft.groups.map((group) => group.groupId)).size !==
        draft.groups.length ||
      new Set(questions.map((question) => question.questionId)).size !==
        questions.length
    ) {
      context.addIssue({
        code: 'custom',
        message:
          'Groups and questions must have unique IDs and at most 100 questions.',
      })
    }
    for (const question of questions) {
      if (question.kind === 'TEXT') continue
      const optionIds = new Set(
        question.options.map((option) => option.optionId)
      )
      if (
        optionIds.size !== question.options.length ||
        (question.solution.correctOptionId !== null &&
          !optionIds.has(question.solution.correctOptionId))
      ) {
        context.addIssue({
          code: 'custom',
          message:
            'Options must have unique IDs and the solution must reference an existing option.',
        })
      }
    }
  })

export type LearningDraft = z.infer<typeof learningDraftSchema>
export type LearningGroup = z.infer<typeof learningGroupSchema>
export type LearningQuestion = z.infer<typeof learningQuestionSchema>

export const playerContentSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    groups: z.array(
      z
        .object({
          groupId: z.string(),
          title: z.string(),
          instruction: documentSchema,
          material: documentSchema,
          questions: z.array(
            z.discriminatedUnion('kind', [
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal('SINGLE_CHOICE'),
                  prompt: documentSchema,
                  options: z.array(learningOptionSchema),
                })
                .strict(),
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal('TEXT'),
                  prompt: documentSchema,
                })
                .strict(),
            ])
          ),
        })
        .strict()
    ),
  })
  .strict()

export const learningResultSchema = z
  .object({
    attemptId: z.string(),
    resultCapability: z.string().nullable(),
    submittedAt: z
      .string()
      .refine((value) => Number.isFinite(Date.parse(value))),
    expiresAt: z.string().refine((value) => Number.isFinite(Date.parse(value))),
    content: playerContentSchema,
    score: z.object({
      earnedPoints: z.number().int().nonnegative(),
      maxPoints: z.number().int().positive(),
      percentage: z.number().int().min(0).max(100),
    }),
    questions: z.array(
      z.discriminatedUnion('kind', [
        z
          .object({
            questionId: z.string(),
            kind: z.literal('SINGLE_CHOICE'),
            selectedOptionId: z.string().nullable(),
            correctOptionId: z.string(),
            isCorrect: z.boolean(),
            earnedPoints: z.union([z.literal(0), z.literal(1)]),
            maxPoints: z.literal(1),
            explanation: documentSchema.nullable(),
          })
          .strict(),
        z
          .object({
            questionId: z.string(),
            kind: z.literal('TEXT'),
            text: z.string().nullable(),
            acceptedAnswers: z
              .array(textAlternativeSchema)
              .min(1)
              .max(MAX_TEXT_ANSWER_ALTERNATIVES),
            isCorrect: z.boolean(),
            earnedPoints: z.union([z.literal(0), z.literal(1)]),
            maxPoints: z.literal(1),
            explanation: documentSchema.nullable(),
          })
          .strict(),
      ])
    ),
  })
  .strict()

export type LearningPlayerContent = z.infer<typeof playerContentSchema>
export type LearningResult = z.infer<typeof learningResultSchema>

export type LearningDocument = z.infer<typeof documentSchema>
