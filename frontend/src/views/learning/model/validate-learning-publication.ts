import { type LearningDraft, textFromDocument } from './learning-content'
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
    if (!textFromDocument(question.prompt).trim())
      issues.push(`${label}: enter a prompt.`)
    if (graphemes(textFromDocument(question.prompt)) > 10_000)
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
