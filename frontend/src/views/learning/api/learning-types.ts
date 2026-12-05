export type LearningAnswer =
  | {
      questionId: string
      kind: 'SINGLE_CHOICE'
      selectedOptionId: string | null
    }
  | { questionId: string; kind: 'TEXT'; text: string }
