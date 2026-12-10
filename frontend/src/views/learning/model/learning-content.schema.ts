import { z } from 'zod'
import {
  CHOICE_OPTION_LIMITS,
  QUESTION_KIND,
} from './learning-question-constants'
import {
  MAX_TEXT_ANSWER_ALTERNATIVES,
  MAX_TEXT_ANSWER_GRAPHEMES,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
} from './learning-text-answer'

const textNodeSchema = z
  .object({ type: z.literal('text'), text: z.string() })
  .strict()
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

const learningOptionsSchema = z
  .array(learningOptionSchema)
  .max(CHOICE_OPTION_LIMITS.MAX)
  .superRefine((options, context) => {
    if (
      new Set(options.map((option) => option.optionId)).size !== options.length
    )
      context.addIssue({
        code: 'custom',
        message: 'Option IDs must be unique.',
      })
  })

const multipleChoicePlayerOptionsSchema = learningOptionsSchema.min(
  CHOICE_OPTION_LIMITS.MIN
)

const optionIdsSchema = z
  .array(z.string().min(1))
  .max(CHOICE_OPTION_LIMITS.MAX)
  .superRefine((optionIds, context) => {
    if (new Set(optionIds).size !== optionIds.length)
      context.addIssue({
        code: 'custom',
        message: 'Option IDs must be unique.',
      })
  })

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
    kind: z.literal(QUESTION_KIND.SINGLE_CHOICE),
    prompt: documentSchema,
    options: learningOptionsSchema,
    solution: z
      .object({ correctOptionId: z.string().min(1).nullable() })
      .strict(),
    explanation: documentSchema,
  })
  .strict()

const textQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal(QUESTION_KIND.TEXT),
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

const multipleChoiceQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal(QUESTION_KIND.MULTIPLE_CHOICE),
    prompt: documentSchema,
    configuration: z.object({ options: learningOptionsSchema }).strict(),
    solution: z
      .object({ correctOptionIds: z.array(z.string().min(1)) })
      .strict(),
    explanation: documentSchema,
  })
  .strict()

export const learningQuestionSchema = z.discriminatedUnion('kind', [
  singleChoiceQuestionSchema,
  multipleChoiceQuestionSchema,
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
      if (question.kind === QUESTION_KIND.TEXT) continue
      if (question.kind === QUESTION_KIND.MULTIPLE_CHOICE) {
        const options = question.configuration.options
        const optionIds = new Set(options.map((option) => option.optionId))
        if (
          optionIds.size !== options.length ||
          new Set(question.solution.correctOptionIds).size !==
            question.solution.correctOptionIds.length ||
          question.solution.correctOptionIds.some((id) => !optionIds.has(id))
        ) {
          context.addIssue({
            code: 'custom',
            message:
              'Options and correct option IDs must be unique and solutions must reference existing options.',
          })
        }
        continue
      }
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
                  kind: z.literal(QUESTION_KIND.SINGLE_CHOICE),
                  prompt: documentSchema,
                  options: learningOptionsSchema,
                })
                .strict(),
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal(QUESTION_KIND.TEXT),
                  prompt: documentSchema,
                })
                .strict(),
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal(QUESTION_KIND.MULTIPLE_CHOICE),
                  prompt: documentSchema,
                  options: multipleChoicePlayerOptionsSchema,
                })
                .strict(),
            ])
          ),
        })
        .strict()
    ),
  })
  .strict()
  .superRefine((content, context) => {
    const questionIds = content.groups.flatMap((group) =>
      group.questions.map((question) => question.questionId)
    )
    if (new Set(questionIds).size !== questionIds.length) {
      context.addIssue({
        code: 'custom',
        path: ['groups'],
        message: 'Player question IDs must be unique.',
      })
    }
  })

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
            kind: z.literal(QUESTION_KIND.SINGLE_CHOICE),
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
            kind: z.literal(QUESTION_KIND.TEXT),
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
        z
          .object({
            questionId: z.string(),
            kind: z.literal(QUESTION_KIND.MULTIPLE_CHOICE),
            selectedOptionIds: optionIdsSchema,
            correctOptionIds: optionIdsSchema.min(1),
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
  .superRefine((result, context) => {
    const questionsById = new Map(
      result.content.groups
        .flatMap((group) => group.questions)
        .map((question) => [question.questionId, question] as const)
    )
    const resultsByQuestionId = new Map<
      string,
      (typeof result.questions)[number]
    >()

    result.questions.forEach((answer, index) => {
      const question = questionsById.get(answer.questionId)
      if (!question || question.kind !== answer.kind) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index, 'questionId'],
          message: 'Result must match a player question of the same kind.',
        })
      }

      if (resultsByQuestionId.has(answer.questionId)) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index, 'questionId'],
          message: 'Each player question must have exactly one result.',
        })
      }
      resultsByQuestionId.set(answer.questionId, answer)

      if (
        answer.kind !== QUESTION_KIND.MULTIPLE_CHOICE ||
        question?.kind !== QUESTION_KIND.MULTIPLE_CHOICE
      ) {
        return
      }

      const optionIds = new Set(
        question.options.map((option) => option.optionId)
      )
      if (
        [...answer.selectedOptionIds, ...answer.correctOptionIds].some(
          (optionId) => !optionIds.has(optionId)
        )
      ) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index],
          message: 'Multiple-choice result IDs must match player options.',
        })
      }
      const selectedOptionIds = new Set(answer.selectedOptionIds)
      const expectedCorrect =
        selectedOptionIds.size === answer.correctOptionIds.length &&
        answer.correctOptionIds.every((optionId) =>
          selectedOptionIds.has(optionId)
        )
      if (
        answer.isCorrect !== expectedCorrect ||
        answer.earnedPoints !== (expectedCorrect ? 1 : 0)
      ) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index],
          message:
            'Multiple-choice correctness and points must match the selected options.',
        })
      }
    })

    for (const question of questionsById.values()) {
      const answer = resultsByQuestionId.get(question.questionId)
      if (!answer || answer.kind !== question.kind) {
        context.addIssue({
          code: 'custom',
          path: ['questions'],
          message:
            'Every player question must have exactly one matching result of the same kind.',
        })
      }
    }
  })

export type LearningPlayerContent = z.infer<typeof playerContentSchema>
export type LearningResult = z.infer<typeof learningResultSchema>

export type LearningDocument = z.infer<typeof documentSchema>
