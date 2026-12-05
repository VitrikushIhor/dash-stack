export const MAX_TEXT_ANSWER_ALTERNATIVES = 20
export const MAX_TEXT_ANSWER_GRAPHEMES = 500

export type LearningAnswerValue =
  string | string[] | Readonly<Record<string, string>>

const graphemeSegmenter = new Intl.Segmenter(undefined, {
  granularity: 'grapheme',
})

export function countTextAnswerGraphemes(value: string): number {
  return Array.from(graphemeSegmenter.segment(value)).length
}

export function normalizeTextAnswer(value: string): string {
  return value.normalize('NFC').trim().toLowerCase().normalize('NFC')
}

export function readAnswerValue(
  answers: Readonly<Record<string, LearningAnswerValue>>,
  questionId: string
): string {
  const answer = Object.hasOwn(answers, questionId)
    ? answers[questionId]
    : undefined
  return typeof answer === 'string' ? answer : ''
}

export function hasAnswerValue(
  answers: Readonly<Record<string, LearningAnswerValue>>,
  questionId: string
): boolean {
  return Object.hasOwn(answers, questionId)
}

export function readGapAnswerValues(
  answers: Readonly<Record<string, LearningAnswerValue>>,
  questionId: string
): Readonly<Record<string, string>> {
  const answer = Object.hasOwn(answers, questionId)
    ? answers[questionId]
    : undefined
  if (typeof answer !== 'object' || answer === null || Array.isArray(answer))
    return {}
  return Object.fromEntries(
    Object.entries(answer).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  )
}

export function readMatchingAnswerValues(
  answers: Readonly<Record<string, LearningAnswerValue>>,
  questionId: string
): Readonly<Record<string, string>> {
  return readGapAnswerValues(answers, questionId)
}

export function isPersistableTextAnswer(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const codeUnit = value.charCodeAt(index)
    if (codeUnit === 0) return false
    if (codeUnit >= 0xd800 && codeUnit <= 0xdbff) {
      const next = value.charCodeAt(index + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false
      index += 1
    } else if (codeUnit >= 0xdc00 && codeUnit <= 0xdfff) return false
  }
  return true
}
