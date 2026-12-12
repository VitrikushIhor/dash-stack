import {
  type LearningDocument,
  type LearningDraft,
  type LearningQuestion,
  textFromDocument,
  visibleTextFromDocument,
} from './learning-content'
import {
  CHOICE_OPTION_LIMITS,
  GAP_LIMITS,
  GAP_MODE,
  LEARNING_TEXT_LIMITS,
  MATCHING_LIMITS,
  MATCHING_SIDE,
  QUESTION_KIND,
} from './learning-question-constants'
import {
  MAX_TEXT_ANSWER_ALTERNATIVES,
  MAX_TEXT_ANSWER_GRAPHEMES,
  countTextAnswerGraphemes as graphemes,
  isPersistableTextAnswer,
  normalizeTextAnswer,
} from './learning-text-answer'

type TextQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.TEXT }
>
type GapsQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
>
type MatchingQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.MATCHING }
>
type MatchingElement = MatchingQuestion['configuration']['left'][number]
type ChoiceQuestion = Exclude<
  LearningQuestion,
  TextQuestion | GapsQuestion | MatchingQuestion
>
type GapDefinition = GapsQuestion['configuration']['gaps'][number]
type GapSolution = GapsQuestion['solution']['gaps'][number]
type ChoiceOption = { optionId: string; label: LearningDocument }

export function validatePublishableContent(content: LearningDraft): string[] {
  const questions = content.groups.flatMap((group) => group.questions)
  return [
    ...validateTestDetails(content),
    ...(questions.length === 0 ? ['Add at least one question.'] : []),
    ...questions.flatMap((question, index) =>
      validateQuestion(question, `Question ${index + 1}`)
    ),
  ]
}

function validateTestDetails(content: LearningDraft): string[] {
  const issues: string[] = []
  if (!content.title.trim()) issues.push('Enter a title.')
  if (graphemes(content.title) > 200)
    issues.push('The title must be 200 characters or fewer.')
  if (graphemes(content.description) > 2_000)
    issues.push('The description must be 2000 characters or fewer.')
  for (const [index, group] of content.groups.entries()) {
    if (graphemes(textFromDocument(group.material)) > 30_000)
      issues.push(
        `Group ${index + 1}: shared text must be 30000 characters or fewer.`
      )
  }
  return issues
}

function validateQuestion(question: LearningQuestion, label: string): string[] {
  const issues: string[] = []
  const promptIsOptional = question.kind === QUESTION_KIND.MATCHING
  if (!promptIsOptional && !visibleTextFromDocument(question.prompt).trim())
    issues.push(`${label}: enter a prompt.`)
  if (
    graphemes(visibleTextFromDocument(question.prompt)) >
    LEARNING_TEXT_LIMITS.PROMPT_GRAPHEMES
  )
    issues.push(
      `${label}: prompt must be ${LEARNING_TEXT_LIMITS.PROMPT_GRAPHEMES} characters or fewer.`
    )
  if (
    graphemes(textFromDocument(question.explanation)) >
    LEARNING_TEXT_LIMITS.EXPLANATION_GRAPHEMES
  )
    issues.push(
      `${label}: explanation must be ${LEARNING_TEXT_LIMITS.EXPLANATION_GRAPHEMES} characters or fewer.`
    )
  return [...issues, ...validateQuestionKind(question, label)]
}

function validateQuestionKind(
  question: LearningQuestion,
  label: string
): string[] {
  if (question.kind === QUESTION_KIND.TEXT)
    return withLabel(
      label,
      validateTextAnswers(question.solution.acceptedAnswers)
    )
  if (question.kind === QUESTION_KIND.GAPS)
    return validateGapsQuestion(question, label)
  if (question.kind === QUESTION_KIND.MATCHING)
    return withLabel(label, validateMatchingQuestion(question))
  return withLabel(label, validateChoiceQuestion(question))
}

function withLabel(label: string, issues: readonly string[]): string[] {
  return issues.map((issue) => `${label}: ${issue}`)
}

function validateGapsQuestion(question: GapsQuestion, label: string): string[] {
  const gaps = question.configuration.gaps
  const issues: string[] = []
  if (gaps.length < GAP_LIMITS.MIN) issues.push('add at least one gap.')
  if (gaps.length > GAP_LIMITS.MAX)
    issues.push(`use no more than ${GAP_LIMITS.MAX} gaps.`)
  return [
    ...withLabel(label, issues),
    ...gaps.flatMap((gap, index) =>
      withLabel(
        `${label}, gap ${index + 1}`,
        validateGap(
          gap,
          question.solution.gaps.find(
            (candidate) => candidate.gapId === gap.gapId
          )
        )
      )
    ),
  ]
}

function validateGap(
  gap: GapDefinition,
  solution: GapSolution | undefined
): string[] {
  if (!solution || solution.mode !== gap.mode)
    return ['complete the gap answer configuration.']
  if (gap.mode === GAP_MODE.SELECT && solution.mode === GAP_MODE.SELECT) {
    const hasValidCorrectOption = hasOption(
      gap.options,
      solution.correctOptionId
    )
    return [
      ...validateChoiceOptions(gap.options),
      ...(hasValidCorrectOption ? [] : ['choose the correct option.']),
    ]
  }
  return solution.mode === GAP_MODE.TEXT
    ? validateTextAnswers(solution.acceptedAnswers)
    : []
}

function validateTextAnswers(answers: readonly string[]): string[] {
  const issues: string[] = []
  if (answers.length === 0) issues.push('add an accepted answer.')
  if (answers.length > MAX_TEXT_ANSWER_ALTERNATIVES)
    issues.push(
      `add no more than ${MAX_TEXT_ANSWER_ALTERNATIVES} accepted answers.`
    )
  if (answers.some((answer) => !answer.trim()))
    issues.push('every accepted answer needs text.')
  if (answers.some((answer) => graphemes(answer) > MAX_TEXT_ANSWER_GRAPHEMES))
    issues.push(
      `accepted answers must be ${MAX_TEXT_ANSWER_GRAPHEMES} characters or fewer.`
    )
  if (answers.some((answer) => !isPersistableTextAnswer(answer)))
    issues.push('accepted answers contain unsupported characters.')
  const normalized = answers.map(normalizeTextAnswer)
  if (new Set(normalized).size !== normalized.length)
    issues.push('accepted answers must be unique.')
  return issues
}

function validateChoiceQuestion(question: ChoiceQuestion): string[] {
  if (question.kind === QUESTION_KIND.MULTIPLE_CHOICE) {
    const options = question.configuration.options
    const correctIds = question.solution.correctOptionIds
    const hasValidCorrectOptions =
      correctIds.length > 0 && correctIds.every((id) => hasOption(options, id))
    return [
      ...validateChoiceOptions(options),
      ...(hasValidCorrectOptions
        ? []
        : ['choose at least one correct option.']),
    ]
  }
  const correctId = question.solution.correctOptionId
  const hasValidCorrectOption =
    Boolean(correctId) && hasOption(question.options, correctId)
  return [
    ...validateChoiceOptions(question.options),
    ...(hasValidCorrectOption ? [] : ['choose the correct option.']),
  ]
}

function validateChoiceOptions(options: readonly ChoiceOption[]): string[] {
  const issues: string[] = []
  const labels = options.map((option) => textFromDocument(option.label))
  if (
    labels.some(
      (text) => graphemes(text) > LEARNING_TEXT_LIMITS.OPTION_GRAPHEMES
    )
  )
    issues.push(
      `option text must be ${LEARNING_TEXT_LIMITS.OPTION_GRAPHEMES} characters or fewer.`
    )
  if (
    options.length < CHOICE_OPTION_LIMITS.MIN ||
    options.length > CHOICE_OPTION_LIMITS.MAX
  )
    issues.push(
      `add between ${CHOICE_OPTION_LIMITS.MIN} and ${CHOICE_OPTION_LIMITS.MAX} options.`
    )
  if (labels.some((text) => !text.trim()))
    issues.push('every option needs text.')
  const normalizedLabels = labels.map(normalizeChoiceLabel)
  if (new Set(normalizedLabels).size !== labels.length)
    issues.push('option text must be unique.')
  return issues
}

function hasOption(
  options: readonly ChoiceOption[],
  optionId: string | null
): boolean {
  return options.some((option) => option.optionId === optionId)
}

function normalizeChoiceLabel(text: string): string {
  return text.normalize('NFC').trim().replace(/ +/gu, ' ')
}

function validateMatchingQuestion(question: MatchingQuestion): string[] {
  const { left, right } = question.configuration
  const hasValidSize =
    left.length >= MATCHING_LIMITS.MIN_PAIRS &&
    left.length <= MATCHING_LIMITS.MAX_PAIRS &&
    right.length === left.length
  return [
    ...(hasValidSize
      ? []
      : [
          `add ${MATCHING_LIMITS.MIN_PAIRS}–${MATCHING_LIMITS.MAX_PAIRS} items to both matching sides.`,
        ]),
    ...validateMatchingSide(MATCHING_SIDE.LEFT, left),
    ...validateMatchingSide(MATCHING_SIDE.RIGHT, right),
    ...validateMatchingPairs(question),
  ]
}

function validateMatchingSide(
  side: string,
  elements: readonly MatchingElement[]
): string[] {
  const labels = elements.map(({ label }) => textFromDocument(label))
  const issues: string[] = []
  if (labels.some((text) => !text.trim()))
    issues.push(`every ${side} item needs text.`)
  if (
    labels.some(
      (text) => graphemes(text) > LEARNING_TEXT_LIMITS.OPTION_GRAPHEMES
    )
  )
    issues.push(
      `each ${side} item must be ${LEARNING_TEXT_LIMITS.OPTION_GRAPHEMES} characters or fewer.`
    )
  const normalizedLabels = labels.map(normalizeChoiceLabel)
  if (new Set(normalizedLabels).size !== normalizedLabels.length)
    issues.push(`${side} item text must be unique.`)
  return issues
}

function validateMatchingPairs(question: MatchingQuestion): string[] {
  const { left, right } = question.configuration
  const { pairs } = question.solution
  const leftIds = new Set(left.map(({ elementId }) => elementId))
  const rightIds = new Set(right.map(({ elementId }) => elementId))
  const pairedLeftIds = new Set(pairs.map(({ leftId }) => leftId))
  const pairedRightIds = new Set(pairs.map(({ rightId }) => rightId))
  const issues: string[] = []
  if (left.some(({ elementId }) => rightIds.has(elementId)))
    issues.push('matching item IDs must be unique across both sides.')
  const pairsAreValid =
    pairs.every(
      (pair) => leftIds.has(pair.leftId) && rightIds.has(pair.rightId)
    ) &&
    pairedLeftIds.size === pairs.length &&
    pairedRightIds.size === pairs.length
  if (!pairsAreValid)
    issues.push('remove duplicate or invalid pair assignments.')
  if (
    pairedLeftIds.size !== left.length ||
    pairedRightIds.size !== right.length
  )
    issues.push('assign each left item to one unique right item.')
  return issues
}
