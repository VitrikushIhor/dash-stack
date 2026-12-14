import {
  GAP_MODE,
  type LearningQuestion,
  type QUESTION_KIND,
} from '@/entities/learning'

export type GapsQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
>

export type GapDefinition = GapsQuestion['configuration']['gaps'][number]

export type GapSolution = GapsQuestion['solution']['gaps'][number]

export type SelectGap = Extract<GapDefinition, { mode: typeof GAP_MODE.SELECT }>

type GapMode = GapDefinition['mode']

export function isGapMode(value: string): value is GapMode {
  return Object.values<string>(GAP_MODE).includes(value)
}

export function emptyGapSolution(gap: GapDefinition): GapSolution {
  return gap.mode === GAP_MODE.TEXT
    ? { gapId: gap.gapId, mode: gap.mode, acceptedAnswers: [''] }
    : { gapId: gap.gapId, mode: gap.mode, correctOptionId: null }
}
