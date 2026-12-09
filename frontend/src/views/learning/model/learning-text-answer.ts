export const MAX_TEXT_ANSWER_GRAPHEMES = 500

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

export function isPersistableTextAnswer(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0)
    if (codePoint === undefined) return false
    if (codePoint === 0 || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
      return false
    }
  }
  return true
}
