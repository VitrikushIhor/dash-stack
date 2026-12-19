import { gapOrder } from './rich-text.model'
import {
  testContentSchema,
  type GapsQuestion,
  type LearningDocument,
  type MatchingQuestion,
  type MultipleChoiceQuestion,
  type QuestionKind,
  type ReviewGroup,
  type ReviewQuestion,
  type SingleChoiceQuestion,
  type TestContent,
} from './test-content.schema'

export const TEST_VISIBILITIES = ['PUBLIC', 'UNLISTED', 'PRIVATE'] as const

export type TestVisibility = (typeof TEST_VISIBILITIES)[number]

/** `reviewLearningTest` result with the content validated (logic map §4). */
export type TestReview = {
  testId: string
  versionNumber: number
  visibility: TestVisibility
  isRestricted: boolean
  content: TestContent
}

export type RawTestReview = {
  testId: string
  versionNumber: number
  visibility: string
  isRestricted: boolean
  content: unknown
}

function isVisibility(value: string): value is TestVisibility {
  return TEST_VISIBILITIES.some((visibility) => visibility === value)
}

/** Validates `LearningJSON` content; `null` when the content or visibility is not understood. */
export function toTestReview(raw: RawTestReview): TestReview | null {
  const content = testContentSchema.safeParse(raw.content)
  if (!content.success || !isVisibility(raw.visibility)) return null
  return {
    testId: raw.testId,
    versionNumber: raw.versionNumber,
    visibility: raw.visibility,
    isRestricted: raw.isRestricted,
    content: content.data,
  }
}

export type NumberedQuestion = { number: number; question: ReviewQuestion }

export type NumberedGroup = { number: number; group: ReviewGroup; questions: NumberedQuestion[] }

/** Groups numbered from 1, questions numbered from 1 across the whole test (m04). */
export function numberGroups(content: TestContent): NumberedGroup[] {
  let questionNumber = 0
  return content.groups.map((group, index) => ({
    number: index + 1,
    group,
    questions: group.questions.map((question) => ({ number: ++questionNumber, question })),
  }))
}

export function questionCount(content: TestContent): number {
  return content.groups.reduce((count, group) => count + group.questions.length, 0)
}

export type ChoiceRow = { key: string; label: LearningDocument; correct: boolean }

export function choiceRows(question: SingleChoiceQuestion | MultipleChoiceQuestion): ChoiceRow[] {
  if (question.kind === 'SINGLE_CHOICE') {
    return question.options.map((option) => ({
      key: option.optionId,
      label: option.label,
      correct: option.optionId === question.solution.correctOptionId,
    }))
  }
  const correct = new Set(question.solution.correctOptionIds)
  return question.configuration.options.map((option) => ({
    key: option.optionId,
    label: option.label,
    correct: correct.has(option.optionId),
  }))
}

export type GapAnswer =
  | { kind: 'text'; key: string; text: string }
  | { kind: 'option'; key: string; label: LearningDocument; correct: boolean }

export type GapRow = { key: string; number: number; mode: 'TEXT' | 'SELECT'; answers: GapAnswer[] }

type GapSolution = GapsQuestion['solution']['gaps'][number]
type GapDefinition = GapsQuestion['configuration']['gaps'][number]

function gapAnswers(definition: GapDefinition, solution: GapSolution | undefined): GapAnswer[] {
  if (definition.mode === 'TEXT') {
    const accepted = solution?.mode === 'TEXT' ? solution.acceptedAnswers : []
    return accepted.map((text, index) => ({ kind: 'text', key: `${index}`, text }))
  }
  const correctOptionId = solution?.mode === 'SELECT' ? solution.correctOptionId : null
  return definition.options.map((option) => ({
    kind: 'option',
    key: option.optionId,
    label: option.label,
    correct: option.optionId === correctOptionId,
  }))
}

/** One row per gap, in prompt order: typed gaps list accepted answers, select gaps their options. */
export function gapRows(question: GapsQuestion): GapRow[] {
  const definitions = new Map(question.configuration.gaps.map((gap) => [gap.gapId, gap]))
  const solutions = new Map(question.solution.gaps.map((gap) => [gap.gapId, gap]))
  return gapOrder(question.prompt).flatMap((gapId, index): GapRow[] => {
    const definition = definitions.get(gapId)
    if (definition === undefined) return []
    return [
      {
        key: gapId,
        number: index + 1,
        mode: definition.mode,
        answers: gapAnswers(definition, solutions.get(gapId)),
      },
    ]
  })
}

export type MatchingRow = { key: string; left: LearningDocument; right: LearningDocument }

/** The correct pairs "left → right"; a pair that names an unknown element is skipped. */
export function matchingRows(question: MatchingQuestion): MatchingRow[] {
  const left = new Map(question.configuration.left.map((element) => [element.elementId, element]))
  const right = new Map(question.configuration.right.map((element) => [element.elementId, element]))
  return question.solution.pairs.flatMap((pair) => {
    const leftElement = left.get(pair.leftId)
    const rightElement = right.get(pair.rightId)
    return leftElement === undefined || rightElement === undefined
      ? []
      : [
          {
            key: `${pair.leftId}:${pair.rightId}`,
            left: leftElement.label,
            right: rightElement.label,
          },
        ]
  })
}

export const QUESTION_KIND_LABELS: Record<QuestionKind, string> = {
  SINGLE_CHOICE: 'Single choice',
  MULTIPLE_CHOICE: 'Multiple choice',
  TEXT: 'Text answer',
  GAPS: 'Fill in the gaps',
  MATCHING: 'Matching',
}

export const VISIBILITY_LABELS: Record<TestVisibility, string> = {
  PUBLIC: 'Public',
  UNLISTED: 'Unlisted',
  PRIVATE: 'Private',
}

export const GAP_MODE_LABELS: Record<GapRow['mode'], string> = {
  TEXT: 'Typed',
  SELECT: 'Select',
}
