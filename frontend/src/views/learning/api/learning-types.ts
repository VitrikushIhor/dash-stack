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
  | {
      questionId: string
      kind: 'GAPS'
      gaps: Array<
        | { gapId: string; mode: 'TEXT'; text: string }
        | { gapId: string; mode: 'SELECT'; selectedOptionId: string | null }
      >
    }
  | {
      questionId: string
      kind: 'MATCHING'
      pairs: Array<{ leftId: string; rightId: string }>
    }
