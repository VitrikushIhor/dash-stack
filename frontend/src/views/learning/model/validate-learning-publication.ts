import {
  type LearningDraft,
  type LearningQuestion,
  textFromDocument,
  textFromGapPrompt,
} from './learning-content'
import { normalizeTextAnswer } from './learning-text-answer'

export function validatePublishableContent(content: LearningDraft): string[] {
  const issues: string[] = []
  if (!content.title.trim()) issues.push('Enter a title.')
  const graphemes = (value: string) =>
    Array.from(
      new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)
    ).length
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
  const questions = content.groups.flatMap((group) => group.questions)
  if (questions.length === 0) issues.push('Add at least one question.')

  for (const [index, question] of questions.entries()) {
    const label = `Question ${index + 1}`
    const promptText =
      question.kind === 'GAPS'
        ? textFromGapPrompt(question.prompt)
        : textFromDocument(question.prompt)
    if (question.kind !== 'MATCHING' && !promptText.trim())
      issues.push(`${label}: enter a prompt.`)
    if (graphemes(promptText) > 10_000)
      issues.push(`${label}: prompt must be 10000 characters or fewer.`)
    if (graphemes(textFromDocument(question.explanation)) > 10_000)
      issues.push(`${label}: explanation must be 10000 characters or fewer.`)
    if (question.kind === 'TEXT') {
      const answers = question.solution.acceptedAnswers.map(normalizeTextAnswer)
      if (answers.length === 0)
        issues.push(`${label}: add at least one accepted answer.`)
      else if (answers.some((answer) => answer.length === 0))
        issues.push(`${label}: accepted answers must not be blank.`)
      if (new Set(answers).size !== answers.length)
        issues.push(`${label}: accepted answers must be unique.`)
      continue
    }
    if (question.kind === 'GAPS') {
      validateGapsPublication(question, label, issues, graphemes)
      continue
    }
    if (question.kind === 'MATCHING') {
      validateMatchingPublication(question, label, issues, graphemes)
      continue
    }
    const options =
      question.kind === 'SINGLE_CHOICE'
        ? question.options
        : question.configuration.options
    if (
      options.some(
        (option) => graphemes(textFromDocument(option.label)) > 1_000
      )
    )
      issues.push(`${label}: option text must be 1000 characters or fewer.`)
    if (options.length < 2 || options.length > 10) {
      issues.push(`${label}: add between 2 and 10 options.`)
    }
    const labels = options.map((option) =>
      textFromDocument(option.label).trim()
    )
    if (labels.some((option) => !option))
      issues.push(`${label}: every option needs text.`)
    if (
      new Set(
        labels.map((option) =>
          option.normalize('NFC').trim().replace(/ +/gu, ' ')
        )
      ).size !== labels.length
    ) {
      issues.push(`${label}: option text must be unique.`)
    }
    const correctOptionIds =
      question.kind === 'SINGLE_CHOICE'
        ? question.solution.correctOptionId === null
          ? []
          : [question.solution.correctOptionId]
        : question.solution.correctOptionIds
    if (
      correctOptionIds.length === 0 ||
      correctOptionIds.some(
        (correctOptionId) =>
          !options.some((option) => option.optionId === correctOptionId)
      )
    ) {
      issues.push(
        question.kind === 'SINGLE_CHOICE'
          ? `${label}: choose the correct option.`
          : `${label}: choose at least one correct option.`
      )
    }
  }
  return issues
}

function validateMatchingPublication(
  question: Extract<LearningQuestion, { kind: 'MATCHING' }>,
  label: string,
  issues: string[],
  graphemes: (value: string) => number
) {
  const { left, right } = question.configuration
  if (
    left.length < 2 ||
    right.length < 2 ||
    left.length > 20 ||
    right.length > 20 ||
    left.length !== right.length
  ) {
    issues.push(`${label}: add between 2 and 20 pairs.`)
  }
  const leftLabels = left.map(({ label: value }) => textFromDocument(value))
  const rightLabels = right.map(({ label: value }) => textFromDocument(value))
  if ([...leftLabels, ...rightLabels].some((value) => graphemes(value) > 1_000))
    issues.push(
      `${label}: matching element text must be 1000 characters or fewer.`
    )
  if ([...leftLabels, ...rightLabels].some((value) => !value.trim()))
    issues.push(`${label}: every matching element needs text.`)
  const normalizeLabel = (value: string) =>
    value.normalize('NFC').trim().replace(/ +/gu, ' ')
  if (
    hasDuplicates(leftLabels.map(normalizeLabel)) ||
    hasDuplicates(rightLabels.map(normalizeLabel))
  ) {
    issues.push(`${label}: labels on each matching side must be unique.`)
  }
  const leftIds = new Set(left.map(({ elementId }) => elementId))
  const rightIds = new Set(right.map(({ elementId }) => elementId))
  const pairedLeftIds = question.solution.pairs.map(({ leftId }) => leftId)
  const pairedRightIds = question.solution.pairs.map(({ rightId }) => rightId)
  if (
    question.solution.pairs.length !== left.length ||
    pairedLeftIds.length !== leftIds.size ||
    pairedRightIds.length !== rightIds.size ||
    pairedLeftIds.some((id) => !leftIds.has(id)) ||
    pairedRightIds.some((id) => !rightIds.has(id)) ||
    hasDuplicates(pairedLeftIds) ||
    hasDuplicates(pairedRightIds)
  ) {
    issues.push(`${label}: complete every matching pair.`)
  }
}

function hasDuplicates(values: readonly string[]): boolean {
  return new Set(values).size !== values.length
}

function validateGapsPublication(
  question: Extract<LearningQuestion, { kind: 'GAPS' }>,
  label: string,
  issues: string[],
  graphemes: (value: string) => number
) {
  if (question.configuration.gaps.length === 0)
    issues.push(`${label}: add at least one gap.`)
  for (const [index, gap] of question.configuration.gaps.entries()) {
    const solution = question.solution.gaps.find(
      (candidate) => candidate.gapId === gap.gapId
    )
    if (!solution || solution.mode !== gap.mode) {
      issues.push(`${label}: complete every gap answer.`)
      continue
    }
    if (gap.mode === 'TEXT' && solution.mode === 'TEXT') {
      const answers = solution.acceptedAnswers.map(normalizeTextAnswer)
      if (answers.length === 0)
        issues.push(`${label}: add an accepted answer for gap ${index + 1}.`)
      else if (answers.some((answer) => answer.length === 0))
        issues.push(
          `${label}: gap ${index + 1} accepted answers must not be blank.`
        )
      if (new Set(answers).size !== answers.length)
        issues.push(
          `${label}: gap ${index + 1} accepted answers must be unique.`
        )
      continue
    }
    if (gap.mode !== 'SELECT' || solution.mode !== 'SELECT') continue
    if (gap.options.length < 2 || gap.options.length > 10)
      issues.push(`${label}: gap ${index + 1} needs between 2 and 10 options.`)
    const optionLabels = gap.options.map((option) =>
      textFromDocument(option.label).trim()
    )
    if (optionLabels.some((optionLabel) => graphemes(optionLabel) > 1_000))
      issues.push(
        `${label}: gap ${index + 1} option text must be 1000 characters or fewer.`
      )
    if (optionLabels.some((optionLabel) => !optionLabel))
      issues.push(`${label}: gap ${index + 1} every option needs text.`)
    if (
      new Set(
        optionLabels.map((optionLabel) =>
          optionLabel.normalize('NFC').trim().replace(/ +/gu, ' ')
        )
      ).size !== optionLabels.length
    )
      issues.push(`${label}: gap ${index + 1} option text must be unique.`)
    if (
      solution.correctOptionId === null ||
      !gap.options.some(
        (option) => option.optionId === solution.correctOptionId
      )
    )
      issues.push(`${label}: choose the correct option for gap ${index + 1}.`)
  }
}
