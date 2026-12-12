import {
  type GAP_MODE,
  type QUESTION_KIND,
} from '../model/learning-question-constants'

export type LearningAnswer =
  | {
      questionId: string
      kind: typeof QUESTION_KIND.MULTIPLE_CHOICE
      selectedOptionIds: string[]
    }
  | {
      questionId: string
      kind: typeof QUESTION_KIND.SINGLE_CHOICE
      selectedOptionId: string | null
    }
  | {
      questionId: string
      kind: typeof QUESTION_KIND.GAPS
      gaps: Array<
        | { gapId: string; mode: typeof GAP_MODE.TEXT; text: string }
        | {
            gapId: string
            mode: typeof GAP_MODE.SELECT
            selectedOptionId: string | null
          }
      >
    }
  | {
      questionId: string
      kind: typeof QUESTION_KIND.MATCHING
      pairs: Array<{ leftId: string; rightId: string }>
    }
  | { questionId: string; kind: typeof QUESTION_KIND.TEXT; text: string }
