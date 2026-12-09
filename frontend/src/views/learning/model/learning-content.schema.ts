import { z } from 'zod'
import {
  MAX_TEXT_ANSWER_GRAPHEMES,
  isPersistableTextAnswer,
  normalizeTextAnswer,
  tryCountTextAnswerGraphemes,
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
  .max(10)
  .superRefine((options, context) => {
    if (
      new Set(options.map((option) => option.optionId)).size !== options.length
    )
      context.addIssue({
        code: 'custom',
        message: 'Option IDs must be unique.',
      })
  })

const optionIdsSchema = z
  .array(z.string().min(1))
  .max(10)
  .superRefine((optionIds, context) => {
    if (new Set(optionIds).size !== optionIds.length)
      context.addIssue({
        code: 'custom',
        message: 'Option IDs must be unique.',
      })
  })

const textAnswerSchema = z.string().superRefine((answer, context) => {
  if (!isPersistableTextAnswer(answer)) {
    context.addIssue({
      code: 'custom',
      message: 'Text answers contain unsupported Unicode characters.',
    })
  }
  const graphemeCount = tryCountTextAnswerGraphemes(answer)
  if (graphemeCount !== null && graphemeCount > MAX_TEXT_ANSWER_GRAPHEMES) {
    context.addIssue({
      code: 'custom',
      message: `Text answers must be ${MAX_TEXT_ANSWER_GRAPHEMES} graphemes or fewer.`,
    })
  }
})

export const learningQuestionSchema = z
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
                  options: learningOptionsSchema,
                })
                .strict(),
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal('MULTIPLE_CHOICE'),
                  prompt: documentSchema,
                  options: learningOptionsSchema.min(2),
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
  .superRefine((content, context) => {
    const questionIds = new Set<string>()
    content.groups.forEach((group, groupIndex) => {
      group.questions.forEach((question, questionIndex) => {
        if (questionIds.has(question.questionId)) {
          context.addIssue({
            code: 'custom',
            path: [
              'groups',
              groupIndex,
              'questions',
              questionIndex,
              'questionId',
            ],
            message: 'Player question IDs must be unique.',
          })
        }
        questionIds.add(question.questionId)
      })
    })
  })

const learningResultAnswerMetadataSchema = z.object({
  questionId: z.string(),
  isCorrect: z.boolean(),
  earnedPoints: z.union([z.literal(0), z.literal(1)]),
  maxPoints: z.literal(1),
  explanation: documentSchema.nullable(),
})

const learningResultAnswerSchema = z.discriminatedUnion('kind', [
  learningResultAnswerMetadataSchema
    .extend({
      kind: z.literal('SINGLE_CHOICE'),
      selectedOptionId: z.string().nullable(),
      correctOptionId: z.string(),
    })
    .strict(),
  learningResultAnswerMetadataSchema
    .extend({
      kind: z.literal('MULTIPLE_CHOICE'),
      selectedOptionIds: optionIdsSchema,
      correctOptionIds: optionIdsSchema.min(1),
    })
    .strict(),
  learningResultAnswerMetadataSchema
    .extend({
      kind: z.literal('TEXT'),
      text: textAnswerSchema.nullable(),
      acceptedAnswers: z.array(textAnswerSchema).min(1).max(20),
    })
    .strict(),
])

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
    questions: z.array(learningResultAnswerSchema),
  })
  .strict()
  .superRefine((result, context) => {
    const questionsById = new Map(
      result.content.groups
        .flatMap((group) => group.questions)
        .map((question) => [question.questionId, question] as const)
    )
    const answersById = new Map<string, LearningResultAnswer>()
    result.questions.forEach((answer, index) => {
      validateResultAnswer(answer, index, questionsById, answersById, context)
    })
    validateResultCoverage(questionsById, answersById, context)
  })

type LearningResultAnswer = z.infer<typeof learningResultAnswerSchema>
type LearningPlayerQuestion = z.infer<
  typeof playerContentSchema
>['groups'][number]['questions'][number]

function validateResultAnswer(
  answer: LearningResultAnswer,
  answerIndex: number,
  questionsById: ReadonlyMap<string, LearningPlayerQuestion>,
  answersById: Map<string, LearningResultAnswer>,
  context: z.RefinementCtx
): void {
  if (answersById.has(answer.questionId)) {
    addResultIssue(
      context,
      ['questions', answerIndex, 'questionId'],
      'Each player question must have exactly one result.'
    )
    return
  }
  answersById.set(answer.questionId, answer)
  const question = questionsById.get(answer.questionId)
  if (!question) {
    addResultIssue(
      context,
      ['questions', answerIndex, 'questionId'],
      'Result kind and question must match player content.'
    )
    return
  }
  if (answer.kind !== question.kind) {
    addResultIssue(
      context,
      ['questions', answerIndex, 'questionId'],
      'Result kind and question must match player content.'
    )
    return
  }
  validateAnswerDetails(answer, question, answerIndex, context)
}

function validateAnswerDetails(
  answer: LearningResultAnswer,
  question: LearningPlayerQuestion,
  answerIndex: number,
  context: z.RefinementCtx
): void {
  if (answer.kind === 'TEXT' && question.kind === 'TEXT') {
    validateTextAnswerDetails(answer, answerIndex, context)
    return
  }
  if (answer.kind === 'SINGLE_CHOICE' && question.kind === 'SINGLE_CHOICE') {
    const selectedIds =
      answer.selectedOptionId === null ? [] : [answer.selectedOptionId]
    validateOptionReferences(
      [...selectedIds, answer.correctOptionId],
      question.options.map((option) => option.optionId),
      answerIndex,
      'Single-choice result IDs must match player options.',
      context
    )
    return
  }
  if (
    answer.kind === 'MULTIPLE_CHOICE' &&
    question.kind === 'MULTIPLE_CHOICE'
  ) {
    validateOptionReferences(
      [...answer.selectedOptionIds, ...answer.correctOptionIds],
      question.options.map((option) => option.optionId),
      answerIndex,
      'Multiple-choice result IDs must match player options.',
      context
    )
  }
}

function validateOptionReferences(
  referencedOptionIds: readonly string[],
  validOptionIds: readonly string[],
  answerIndex: number,
  message: string,
  context: z.RefinementCtx
): void {
  const validIds = new Set(validOptionIds)
  if (referencedOptionIds.every((optionId) => validIds.has(optionId))) return
  addResultIssue(context, ['questions', answerIndex], message)
}

function validateTextAnswerDetails(
  answer: Extract<LearningResultAnswer, { kind: 'TEXT' }>,
  answerIndex: number,
  context: z.RefinementCtx
): void {
  const normalizedAcceptedAnswers =
    answer.acceptedAnswers.map(normalizeTextAnswer)
  if (answer.text !== null && normalizeTextAnswer(answer.text) === '') {
    addResultIssue(
      context,
      ['questions', answerIndex, 'text'],
      'Empty text answers must be returned as null.'
    )
  }
  if (
    normalizedAcceptedAnswers.some((accepted) => accepted.length === 0) ||
    new Set(normalizedAcceptedAnswers).size !== normalizedAcceptedAnswers.length
  ) {
    addResultIssue(
      context,
      ['questions', answerIndex, 'acceptedAnswers'],
      'Accepted text answers must be non-empty and unique after normalization.'
    )
  }
}

function validateResultCoverage(
  questionsById: ReadonlyMap<string, LearningPlayerQuestion>,
  answersById: ReadonlyMap<string, LearningResultAnswer>,
  context: z.RefinementCtx
): void {
  for (const questionId of questionsById.keys()) {
    if (answersById.has(questionId)) continue
    addResultIssue(
      context,
      ['questions'],
      'Each player question must have exactly one result.'
    )
  }
}

function addResultIssue(
  context: z.RefinementCtx,
  path: (string | number)[],
  message: string
): void {
  context.addIssue({ code: 'custom', path, message })
}

export type LearningPlayerContent = z.infer<typeof playerContentSchema>
export type LearningResult = z.infer<typeof learningResultSchema>

export type LearningDocument = z.infer<typeof documentSchema>
