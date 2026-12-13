import { z } from 'zod'
import {
  documentSchema,
  gapIdsFromDocument,
  gapPromptSchema,
} from './learning-document.schema'
import { hasUniqueValues, promptMatchesGapIds } from './learning-draft.schema'
import {
  CHOICE_OPTION_LIMITS,
  GAP_LIMITS,
  GAP_MODE,
  MATCHING_LIMITS,
  MAX_LEARNING_QUESTIONS,
  QUESTION_KIND,
} from './learning-question-constants'
import {
  MAX_TEXT_ANSWER_ALTERNATIVES,
  MAX_TEXT_ANSWER_GRAPHEMES,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
} from './learning-text-answer'

const learningOptionSchema = z
  .object({
    optionId: z.string().min(1),
    label: documentSchema,
  })
  .strict()

export const learningOptionsSchema = z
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

export const multipleChoicePlayerOptionsSchema = learningOptionsSchema.min(
  CHOICE_OPTION_LIMITS.MIN
)

export const optionIdsSchema = z
  .array(z.string().min(1))
  .max(CHOICE_OPTION_LIMITS.MAX)
  .superRefine((optionIds, context) => {
    if (new Set(optionIds).size !== optionIds.length)
      context.addIssue({
        code: 'custom',
        message: 'Option IDs must be unique.',
      })
  })

export const textAlternativeSchema = z
  .string()
  .superRefine((answer, context) => {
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

const textGapDefinitionSchema = z
  .object({ gapId: z.string().min(1), mode: z.literal(GAP_MODE.TEXT) })
  .strict()

const selectGapDefinitionSchema = z
  .object({
    gapId: z.string().min(1),
    mode: z.literal(GAP_MODE.SELECT),
    options: learningOptionsSchema,
  })
  .strict()

export const gapDefinitionSchema = z.discriminatedUnion('mode', [
  textGapDefinitionSchema,
  selectGapDefinitionSchema,
])

const textGapSolutionSchema = z
  .object({
    gapId: z.string().min(1),
    mode: z.literal(GAP_MODE.TEXT),
    acceptedAnswers: z
      .array(textAlternativeSchema)
      .max(MAX_TEXT_ANSWER_ALTERNATIVES),
  })
  .strict()

const selectGapSolutionSchema = z
  .object({
    gapId: z.string().min(1),
    mode: z.literal(GAP_MODE.SELECT),
    correctOptionId: z.string().min(1).nullable(),
  })
  .strict()

export const gapSolutionSchema = z.discriminatedUnion('mode', [
  textGapSolutionSchema,
  selectGapSolutionSchema,
])

export const gapsQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal(QUESTION_KIND.GAPS),
    prompt: gapPromptSchema,
    configuration: z
      .object({ gaps: z.array(gapDefinitionSchema).max(GAP_LIMITS.MAX) })
      .strict(),
    solution: z
      .object({ gaps: z.array(gapSolutionSchema).max(GAP_LIMITS.MAX) })
      .strict(),
    explanation: documentSchema,
  })
  .strict()

const matchingElementSchema = z
  .object({ elementId: z.string().min(1), label: documentSchema })
  .strict()

const matchingElementsSchema = z
  .array(matchingElementSchema)
  .max(MATCHING_LIMITS.MAX_PAIRS)

const matchingPairSchema = z
  .object({ leftId: z.string().min(1), rightId: z.string().min(1) })
  .strict()

const matchingQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal(QUESTION_KIND.MATCHING),
    prompt: documentSchema,
    configuration: z
      .object({ left: matchingElementsSchema, right: matchingElementsSchema })
      .strict(),
    solution: z
      .object({
        pairs: z.array(matchingPairSchema).max(MATCHING_LIMITS.MAX_PAIRS),
      })
      .strict(),
    explanation: documentSchema,
  })
  .strict()
  .superRefine((question, context) => addMatchingDraftIssues(question, context))

type MatchingElement = z.infer<typeof matchingElementSchema>

export function elementIdsOf(elements: readonly MatchingElement[]): string[] {
  return elements.map(({ elementId }) => elementId)
}

function sharesElementIds(
  left: readonly MatchingElement[],
  right: readonly MatchingElement[]
): boolean {
  const rightIds = new Set(elementIdsOf(right))
  return left.some(({ elementId }) => rightIds.has(elementId))
}

function addMatchingDraftIssues(
  question: z.infer<typeof matchingQuestionSchema>,
  context: z.RefinementCtx
): void {
  const { left, right } = question.configuration
  const leftIds = elementIdsOf(left)
  const rightIds = elementIdsOf(right)
  if (!hasUniqueValues(leftIds) || !hasUniqueValues(rightIds))
    context.addIssue({
      code: 'custom',
      path: ['configuration'],
      message: 'Matching element IDs must be unique within each side.',
    })
  if (sharesElementIds(left, right))
    context.addIssue({
      code: 'custom',
      path: ['configuration'],
      message: 'Matching element IDs must be unique across both sides.',
    })
  const { pairs } = question.solution
  const referencesKnownElements = pairs.every(
    (pair) => leftIds.includes(pair.leftId) && rightIds.includes(pair.rightId)
  )
  const isOneToOne =
    hasUniqueValues(pairs.map(({ leftId }) => leftId)) &&
    hasUniqueValues(pairs.map(({ rightId }) => rightId))
  if (!referencesKnownElements || !isOneToOne)
    context.addIssue({
      code: 'custom',
      path: ['solution', 'pairs'],
      message:
        'Matching assignments must reference existing, unassigned elements.',
    })
}

const gapsPlayerDefinitionSchema = z.discriminatedUnion('mode', [
  textGapDefinitionSchema,
  z
    .object({
      gapId: z.string().min(1),
      mode: z.literal(GAP_MODE.SELECT),
      options: multipleChoicePlayerOptionsSchema,
    })
    .strict(),
])

export const gapsPlayerQuestionSchema = z
  .object({
    questionId: z.string(),
    kind: z.literal(QUESTION_KIND.GAPS),
    prompt: gapPromptSchema,
    configuration: z
      .object({
        gaps: z
          .array(gapsPlayerDefinitionSchema)
          .min(GAP_LIMITS.MIN)
          .max(GAP_LIMITS.MAX),
      })
      .strict(),
  })
  .strict()
  .superRefine((question, context) => {
    const gapIds = question.configuration.gaps.map(({ gapId }) => gapId)
    if (!promptMatchesGapIds(gapIdsFromDocument(question.prompt), gapIds)) {
      context.addIssue({
        code: 'custom',
        message: 'Player prompt nodes must match the gap configuration.',
      })
    }
  })

const matchingPlayerElementsSchema = z
  .array(matchingElementSchema)
  .min(MATCHING_LIMITS.MIN_PAIRS)
  .max(MATCHING_LIMITS.MAX_PAIRS)
  .refine((elements) => hasUniqueValues(elementIdsOf(elements)), {
    message: 'Element IDs must be unique.',
  })

export const matchingPlayerQuestionSchema = z
  .object({
    questionId: z.string(),
    kind: z.literal(QUESTION_KIND.MATCHING),
    prompt: documentSchema,
    configuration: z
      .object({
        left: matchingPlayerElementsSchema,
        right: matchingPlayerElementsSchema,
      })
      .strict(),
  })
  .strict()
  .superRefine((question, context) => {
    const { left, right } = question.configuration
    if (sharesElementIds(left, right))
      context.addIssue({
        code: 'custom',
        path: ['configuration'],
        message: 'Matching element IDs must be unique across both sides.',
      })
    if (left.length !== right.length)
      context.addIssue({
        code: 'custom',
        path: ['configuration', 'right'],
        message: 'Matching sides must contain the same number of elements.',
      })
  })

export const learningQuestionSchema = z.discriminatedUnion('kind', [
  singleChoiceQuestionSchema,
  multipleChoiceQuestionSchema,
  textQuestionSchema,
  gapsQuestionSchema,
  matchingQuestionSchema,
])

export const learningGroupSchema = z
  .object({
    groupId: z.string().min(1),
    title: z.string(),
    instruction: documentSchema,
    material: documentSchema,
    questions: z.array(learningQuestionSchema).max(MAX_LEARNING_QUESTIONS),
  })
  .strict()
