import { z } from 'zod'
import { documentSchema } from './learning-document.schema'
import { hasUniqueValues } from './learning-draft.schema'
import { playerContentSchema } from './learning-player.schema'
import { GAP_MODE, QUESTION_KIND } from './learning-question-constants'
import {
  elementIdsOf,
  type gapsPlayerQuestionSchema,
  type matchingPlayerQuestionSchema,
  optionIdsSchema,
  textAlternativeSchema,
} from './learning-question.schema'
import { MAX_TEXT_ANSWER_ALTERNATIVES } from './learning-text-answer'

const resultPointsSchema = {
  isCorrect: z.boolean(),
  earnedPoints: z.union([z.literal(0), z.literal(1)]),
  maxPoints: z.literal(1),
}

const gapResultSchema = z.discriminatedUnion('mode', [
  z
    .object({
      gapId: z.string(),
      mode: z.literal(GAP_MODE.TEXT),
      text: z.string().nullable(),
      acceptedAnswers: z
        .array(textAlternativeSchema)
        .min(1)
        .max(MAX_TEXT_ANSWER_ALTERNATIVES),
      ...resultPointsSchema,
    })
    .strict(),
  z
    .object({
      gapId: z.string(),
      mode: z.literal(GAP_MODE.SELECT),
      selectedOptionId: z.string().nullable(),
      correctOptionId: z.string(),
      ...resultPointsSchema,
    })
    .strict(),
])

const gapsResultSchema = z
  .object({
    questionId: z.string(),
    kind: z.literal(QUESTION_KIND.GAPS),
    gaps: z.array(gapResultSchema),
    earnedPoints: z.number().int().nonnegative(),
    maxPoints: z.number().int().positive(),
    explanation: documentSchema.nullable(),
  })
  .strict()

type GapsPlayerQuestion = z.infer<typeof gapsPlayerQuestionSchema>

type GapsPlayerDefinition = GapsPlayerQuestion['configuration']['gaps'][number]

type GapResult = z.infer<typeof gapResultSchema>

function selectGapResultMatches(
  gap: Extract<GapResult, { mode: typeof GAP_MODE.SELECT }>,
  definition: Extract<GapsPlayerDefinition, { mode: typeof GAP_MODE.SELECT }>
): boolean {
  const optionIds = new Set(definition.options.map(({ optionId }) => optionId))
  return (
    optionIds.has(gap.correctOptionId) &&
    (gap.selectedOptionId === null || optionIds.has(gap.selectedOptionId))
  )
}

function gapResultMatches(
  gap: GapResult,
  definition: GapsPlayerDefinition | undefined
): boolean {
  if (!definition || definition.mode !== gap.mode) return false
  if (gap.isCorrect !== (gap.earnedPoints === 1)) return false
  if (gap.mode === GAP_MODE.SELECT && definition.mode === GAP_MODE.SELECT)
    return selectGapResultMatches(gap, definition)
  return true
}

function gapsResultMatchesQuestion(
  answer: z.infer<typeof gapsResultSchema>,
  question: GapsPlayerQuestion
): boolean {
  const definitions = new Map(
    question.configuration.gaps.map((gap) => [gap.gapId, gap] as const)
  )
  const earnedPoints = sumEarnedPoints(answer.gaps)
  return (
    answer.gaps.length === definitions.size &&
    hasUniqueValues(answer.gaps.map(({ gapId }) => gapId)) &&
    answer.earnedPoints === earnedPoints &&
    answer.maxPoints === answer.gaps.length &&
    answer.gaps.every((gap) =>
      gapResultMatches(gap, definitions.get(gap.gapId))
    )
  )
}

const matchingResultSchema = z
  .object({
    questionId: z.string(),
    kind: z.literal(QUESTION_KIND.MATCHING),
    pairs: z.array(
      z
        .object({
          leftId: z.string(),
          selectedRightId: z.string().nullable(),
          correctRightId: z.string(),
          ...resultPointsSchema,
        })
        .strict()
    ),
    earnedPoints: z.number().int().nonnegative(),
    maxPoints: z.number().int().positive(),
    explanation: documentSchema.nullable(),
  })
  .strict()

type MatchingPlayerQuestion = z.infer<typeof matchingPlayerQuestionSchema>

type MatchingResult = z.infer<typeof matchingResultSchema>

type MatchingPairResult = MatchingResult['pairs'][number]

function sumEarnedPoints(items: readonly { earnedPoints: number }[]): number {
  return items.reduce((total, item) => total + item.earnedPoints, 0)
}

function matchingPairResultMatches(
  pair: MatchingPairResult,
  leftIds: ReadonlySet<string>,
  rightIds: ReadonlySet<string>
): boolean {
  const selectedIsKnown =
    pair.selectedRightId === null || rightIds.has(pair.selectedRightId)
  const isCorrect = pair.selectedRightId === pair.correctRightId
  return (
    leftIds.has(pair.leftId) &&
    rightIds.has(pair.correctRightId) &&
    selectedIsKnown &&
    pair.isCorrect === isCorrect &&
    pair.isCorrect === (pair.earnedPoints === 1)
  )
}

function matchingResultMatchesQuestion(
  answer: MatchingResult,
  question: MatchingPlayerQuestion
): boolean {
  const leftIds = new Set(elementIdsOf(question.configuration.left))
  const rightIds = new Set(elementIdsOf(question.configuration.right))
  const { pairs } = answer
  const selectedRightIds = pairs.flatMap(({ selectedRightId }) =>
    selectedRightId === null ? [] : [selectedRightId]
  )
  const correctRightIds = pairs.map(({ correctRightId }) => correctRightId)
  const hasOneResultPerLeftItem =
    pairs.length === leftIds.size &&
    hasUniqueValues(pairs.map(({ leftId }) => leftId))
  const exposesEachTargetOnce =
    correctRightIds.length === rightIds.size &&
    hasUniqueValues(correctRightIds) &&
    hasUniqueValues(selectedRightIds)
  const pointsAddUp =
    answer.earnedPoints === sumEarnedPoints(pairs) &&
    answer.maxPoints === pairs.length
  return (
    hasOneResultPerLeftItem &&
    exposesEachTargetOnce &&
    pointsAddUp &&
    pairs.every((pair) => matchingPairResultMatches(pair, leftIds, rightIds))
  )
}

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
        gapsResultSchema,
        matchingResultSchema,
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
        answer.kind === QUESTION_KIND.MATCHING &&
        question?.kind === QUESTION_KIND.MATCHING
      ) {
        if (!matchingResultMatchesQuestion(answer, question))
          context.addIssue({
            code: 'custom',
            path: ['questions', index, 'pairs'],
            message:
              'Matching result IDs, assignments and points must match the player question.',
          })
        return
      }
      if (
        answer.kind === QUESTION_KIND.GAPS &&
        question?.kind === QUESTION_KIND.GAPS
      ) {
        if (!gapsResultMatchesQuestion(answer, question)) {
          context.addIssue({
            code: 'custom',
            path: ['questions', index, 'gaps'],
            message:
              'Gaps result IDs and modes must match the player question.',
          })
        }
        return
      }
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
