import { z } from 'zod'
import { gapIdsFromDocument } from './learning-document.schema'
import {
  GAP_MODE,
  MAX_LEARNING_GROUPS,
  QUESTION_KIND,
} from './learning-question-constants'
import {
  type gapDefinitionSchema,
  type gapSolutionSchema,
  type gapsQuestionSchema,
  learningGroupSchema,
  type learningQuestionSchema,
} from './learning-question.schema'

type GapsDraftQuestion = z.infer<typeof gapsQuestionSchema>

type GapDefinition = z.infer<typeof gapDefinitionSchema>

type GapSolution = z.infer<typeof gapSolutionSchema>

export function hasUniqueValues(values: readonly string[]): boolean {
  return new Set(values).size === values.length
}

export function promptMatchesGapIds(
  promptGapIds: readonly string[],
  gapIds: readonly string[]
): boolean {
  return (
    hasUniqueValues(gapIds) &&
    hasUniqueValues(promptGapIds) &&
    promptGapIds.length === gapIds.length &&
    promptGapIds.every((gapId) => gapIds.includes(gapId))
  )
}

function gapDefinitionIssue(
  definition: GapDefinition,
  solution: GapSolution | undefined
): string | null {
  if (!solution || solution.mode !== definition.mode)
    return 'Gap definitions and solutions must use the same IDs and modes.'
  if (definition.mode !== GAP_MODE.SELECT || solution.mode !== GAP_MODE.SELECT)
    return null
  const optionIds = new Set(definition.options.map(({ optionId }) => optionId))
  const hasValidCorrectOption =
    solution.correctOptionId === null || optionIds.has(solution.correctOptionId)
  return optionIds.size === definition.options.length && hasValidCorrectOption
    ? null
    : 'Selectable gaps need unique options and a valid correct option.'
}

function addGapsDraftIssues(
  question: GapsDraftQuestion,
  context: z.RefinementCtx
): void {
  const definitionIds = question.configuration.gaps.map(({ gapId }) => gapId)
  const solutionsById = new Map(
    question.solution.gaps.map(
      (solution) => [solution.gapId, solution] as const
    )
  )
  const hasOneSolutionPerGap =
    question.solution.gaps.length === definitionIds.length &&
    solutionsById.size === definitionIds.length
  if (
    !promptMatchesGapIds(gapIdsFromDocument(question.prompt), definitionIds) ||
    !hasOneSolutionPerGap
  ) {
    context.addIssue({
      code: 'custom',
      message:
        'Each gap needs one unique prompt node, definition and solution.',
    })
  }
  for (const definition of question.configuration.gaps) {
    const issue = gapDefinitionIssue(
      definition,
      solutionsById.get(definition.gapId)
    )
    if (issue) context.addIssue({ code: 'custom', message: issue })
  }
}

export const learningDraftSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    groups: z.array(learningGroupSchema).max(MAX_LEARNING_GROUPS),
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
      const issue = choiceDraftIssue(question)
      if (issue) context.addIssue({ code: 'custom', message: issue })
      if (question.kind === QUESTION_KIND.GAPS)
        addGapsDraftIssues(question, context)
    }
  })

type DraftQuestion = z.infer<typeof learningQuestionSchema>

function choiceDraftIssue(question: DraftQuestion): string | null {
  if (question.kind === QUESTION_KIND.MULTIPLE_CHOICE) {
    const { options } = question.configuration
    const { correctOptionIds } = question.solution
    const optionIds = new Set(options.map(({ optionId }) => optionId))
    const isConsistent =
      optionIds.size === options.length &&
      hasUniqueValues(correctOptionIds) &&
      correctOptionIds.every((id) => optionIds.has(id))
    return isConsistent
      ? null
      : 'Options and correct option IDs must be unique and solutions must reference existing options.'
  }
  if (question.kind !== QUESTION_KIND.SINGLE_CHOICE) return null
  const optionIds = new Set(question.options.map(({ optionId }) => optionId))
  const { correctOptionId } = question.solution
  const isConsistent =
    optionIds.size === question.options.length &&
    (correctOptionId === null || optionIds.has(correctOptionId))
  return isConsistent
    ? null
    : 'Options must have unique IDs and the solution must reference an existing option.'
}

export type LearningDraft = z.infer<typeof learningDraftSchema>

export type LearningGroup = z.infer<typeof learningGroupSchema>

export type LearningQuestion = z.infer<typeof learningQuestionSchema>
