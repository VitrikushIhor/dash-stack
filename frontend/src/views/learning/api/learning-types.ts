import type { QUESTION_KIND } from '../model/learning-question-constants'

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
  | { questionId: string; kind: typeof QUESTION_KIND.TEXT; text: string }
