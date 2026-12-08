import {
  type LearningDraft,
  textFromDocument,
  visibleTextFromDocument,
} from './learning-content'
import {
  MAX_TEXT_ANSWER_ALTERNATIVES,
  MAX_TEXT_ANSWER_GRAPHEMES,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
  normalizeTextAnswer,
} from './learning-text-answer'

export function validatePublishableContent(content: LearningDraft): string[] {
  const issues: string[] = []
  if (!content.title.trim()) issues.push('Enter a title.')
  const graphemes = countTextAnswerGraphemes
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
    if (
      question.kind !== 'MATCHING' &&
      !textFromDocument(question.prompt).trim()
    )
      issues.push(`${label}: enter a prompt.`)
    if (graphemes(visibleTextFromDocument(question.prompt)) > 10_000)
      issues.push(`${label}: prompt must be 10000 characters or fewer.`)
    if (graphemes(textFromDocument(question.explanation)) > 10_000)
      issues.push(`${label}: explanation must be 10000 characters or fewer.`)
    if (question.kind === 'GAPS') {
      if (question.configuration.gaps.length === 0)
        issues.push(`${label}: add at least one gap.`)
      if (question.configuration.gaps.length > 20)
        issues.push(`${label}: use no more than 20 gaps.`)
      for (const [gapIndex, gap] of question.configuration.gaps.entries()) {
        const gapLabel = `${label}, gap ${gapIndex + 1}`
        const solution = question.solution.gaps.find(
          (candidate) => candidate.gapId === gap.gapId
        )
        if (!solution || solution.mode !== gap.mode) {
          issues.push(`${gapLabel}: complete the gap answer configuration.`)
          continue
        }
        if (gap.mode === 'TEXT' && solution.mode === 'TEXT') {
          const answers = solution.acceptedAnswers
          if (answers.length === 0)
            issues.push(`${gapLabel}: add an accepted answer.`)
          if (answers.length > MAX_TEXT_ANSWER_ALTERNATIVES)
            issues.push(
              `${gapLabel}: add no more than ${MAX_TEXT_ANSWER_ALTERNATIVES} accepted answers.`
            )
          if (answers.some((answer) => !answer.trim()))
            issues.push(`${gapLabel}: every accepted answer needs text.`)
          if (
            answers.some(
              (answer) => graphemes(answer) > MAX_TEXT_ANSWER_GRAPHEMES
            )
          )
            issues.push(
              `${gapLabel}: accepted answers must be ${MAX_TEXT_ANSWER_GRAPHEMES} characters or fewer.`
            )
          if (answers.some((answer) => !isPersistableTextAnswer(answer)))
            issues.push(
              `${gapLabel}: accepted answers contain unsupported characters.`
            )
          const normalized = answers.map(normalizeTextAnswer)
          if (new Set(normalized).size !== normalized.length)
            issues.push(`${gapLabel}: accepted answers must be unique.`)
          continue
        }
        if (gap.mode !== 'SELECT' || solution.mode !== 'SELECT') continue
        const options = gap.options
        if (options.length < 2 || options.length > 10)
          issues.push(`${gapLabel}: add between 2 and 10 options.`)
        if (
          options.some(
            (option) => graphemes(textFromDocument(option.label)) > 1_000
          )
        )
          issues.push(
            `${gapLabel}: option text must be 1000 characters or fewer.`
          )
        const labels = options.map((option) => textFromDocument(option.label))
        if (labels.some((option) => !option.trim()))
          issues.push(`${gapLabel}: every option needs text.`)
        if (
          new Set(labels.map(normalizeVisibleChoiceLabel)).size !==
          labels.length
        )
          issues.push(`${gapLabel}: option text must be unique.`)
        if (
          !solution.correctOptionId ||
          !options.some(
            (option) => option.optionId === solution.correctOptionId
          )
        )
          issues.push(`${gapLabel}: choose the correct option.`)
      }
      continue
    }
    if (question.kind === 'MATCHING') {
      const { left, right } = question.configuration
      if (left.length < 2 || left.length > 20 || right.length !== left.length)
        issues.push(`${label}: add 2–20 items to both matching sides.`)
      const validateSide = (
        sideName: 'left' | 'right',
        elements: typeof left
      ) => {
        const visibleLabels = elements.map(({ label: document }) =>
          textFromDocument(document)
        )
        if (visibleLabels.some((value) => !value.trim()))
          issues.push(`${label}: every ${sideName} item needs text.`)
        if (visibleLabels.some((value) => graphemes(value) > 1_000))
          issues.push(
            `${label}: each ${sideName} item must be 1000 characters or fewer.`
          )
        const normalizedLabels = visibleLabels.map(normalizeVisibleChoiceLabel)
        if (new Set(normalizedLabels).size !== normalizedLabels.length)
          issues.push(`${label}: ${sideName} item text must be unique.`)
      }
      validateSide('left', left)
      validateSide('right', right)
      const leftIds = new Set(left.map(({ elementId }) => elementId))
      const rightIds = new Set(right.map(({ elementId }) => elementId))
      if (left.some(({ elementId }) => rightIds.has(elementId)))
        issues.push(
          `${label}: matching item IDs must be unique across both sides.`
        )
      const assignedLeftIds = new Set<string>()
      const assignedRightIds = new Set<string>()
      for (const pair of question.solution.pairs) {
        if (
          !leftIds.has(pair.leftId) ||
          !rightIds.has(pair.rightId) ||
          assignedLeftIds.has(pair.leftId) ||
          assignedRightIds.has(pair.rightId)
        ) {
          issues.push(`${label}: remove duplicate or invalid pair assignments.`)
          break
        }
        assignedLeftIds.add(pair.leftId)
        assignedRightIds.add(pair.rightId)
      }
      if (
        assignedLeftIds.size !== left.length ||
        assignedRightIds.size !== right.length
      )
        issues.push(`${label}: assign each left item to one unique right item.`)
      continue
    }
    if (question.kind === 'TEXT') {
      const answers = question.solution.acceptedAnswers
      if (answers.length === 0) issues.push(`${label}: add an accepted answer.`)
      if (answers.length > MAX_TEXT_ANSWER_ALTERNATIVES)
        issues.push(
          `${label}: add no more than ${MAX_TEXT_ANSWER_ALTERNATIVES} accepted answers.`
        )
      if (answers.some((answer) => !answer.trim()))
        issues.push(`${label}: every accepted answer needs text.`)
      if (
        answers.some((answer) => graphemes(answer) > MAX_TEXT_ANSWER_GRAPHEMES)
      )
        issues.push(
          `${label}: accepted answers must be ${MAX_TEXT_ANSWER_GRAPHEMES} characters or fewer.`
        )
      if (answers.some((answer) => !isPersistableTextAnswer(answer)))
        issues.push(
          `${label}: accepted answers contain unsupported characters.`
        )
      const normalized = answers.map(normalizeTextAnswer)
      if (new Set(normalized).size !== normalized.length)
        issues.push(`${label}: accepted answers must be unique.`)
    } else {
      const options =
        question.kind === 'MULTIPLE_CHOICE'
          ? question.configuration.options
          : question.options
      if (
        options.some(
          (option) => graphemes(textFromDocument(option.label)) > 1_000
        )
      )
        issues.push(`${label}: option text must be 1000 characters or fewer.`)
      if (options.length < 2 || options.length > 10) {
        issues.push(`${label}: add between 2 and 10 options.`)
      }
      const labels = options.map((option) => textFromDocument(option.label))
      if (labels.some((option) => !option.trim()))
        issues.push(`${label}: every option needs text.`)
      if (
        new Set(labels.map(normalizeVisibleChoiceLabel)).size !== labels.length
      ) {
        issues.push(`${label}: option text must be unique.`)
      }
      if (question.kind === 'MULTIPLE_CHOICE') {
        const correctIds = question.solution.correctOptionIds
        if (
          correctIds.length === 0 ||
          correctIds.some(
            (id) => !options.some((option) => option.optionId === id)
          )
        ) {
          issues.push(`${label}: choose at least one correct option.`)
        }
      } else if (
        !question.solution.correctOptionId ||
        !options.some(
          (option) => option.optionId === question.solution.correctOptionId
        )
      ) {
        issues.push(`${label}: choose the correct option.`)
      }
    }
  }
  return issues
}

function normalizeVisibleChoiceLabel(value: string): string {
  return value.normalize('NFC').trim().replace(/ +/gu, ' ')
}
