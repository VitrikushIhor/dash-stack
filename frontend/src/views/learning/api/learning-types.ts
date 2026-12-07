export type LearningAnswer =
  | {
      questionId: string
      kind: 'SINGLE_CHOICE'
      selectedOptionId: string | null
    }
  | {
      questionId: string
      kind: 'MULTIPLE_CHOICE'
      selectedOptionIds: string[]
    }
  | {
      questionId: string
      kind: 'TEXT'
      text: string
    }
