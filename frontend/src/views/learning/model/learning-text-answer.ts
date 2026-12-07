export const MAX_TEXT_ANSWER_GRAPHEMES = 500
export type LearningAnswerValue =
  string | string[] | Readonly<Record<string, string>>

let graphemeSegmenter: Intl.Segmenter | null | undefined

function getGraphemeSegmenter(): Intl.Segmenter | null {
  if (graphemeSegmenter !== undefined) return graphemeSegmenter
  if (typeof Intl === 'undefined' || typeof Intl.Segmenter !== 'function') {
    graphemeSegmenter = null
    return graphemeSegmenter
  }
  graphemeSegmenter = new Intl.Segmenter(undefined, {
    granularity: 'grapheme',
  })
  return graphemeSegmenter
}

export function countTextAnswerGraphemes(value: string): number {
  const segmenter = getGraphemeSegmenter()
  if (!segmenter)
    throw new Error('Grapheme counting is unavailable in this environment')
  return Array.from(segmenter.segment(value)).length
}

export function canCountTextAnswerGraphemes(): boolean {
  return getGraphemeSegmenter() !== null
}

export function tryCountTextAnswerGraphemes(value: string): number | null {
  const segmenter = getGraphemeSegmenter()
  return segmenter ? Array.from(segmenter.segment(value)).length : null
}

export function normalizeTextAnswer(value: string): string {
  return value.normalize('NFC').trim().toLowerCase().normalize('NFC')
}

export function readTextAnswer(
  answers: Readonly<Record<string, LearningAnswerValue>>,
  questionId: string
): string {
  const answer = answers[questionId]
  return typeof answer === 'string' ? answer : ''
}

export function readGapAnswerValues(
  answers: Readonly<Record<string, LearningAnswerValue>>,
  questionId: string
): Readonly<Record<string, string>> {
  const answer = answers[questionId]
  if (typeof answer !== 'object' || answer === null || Array.isArray(answer))
    return {}
  return Object.fromEntries(
    Object.entries(answer).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  )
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
