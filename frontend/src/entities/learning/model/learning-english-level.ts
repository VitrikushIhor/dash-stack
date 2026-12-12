export const LEARNING_ENGLISH_LEVELS = [
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
] as const

export type LearningEnglishLevel = (typeof LEARNING_ENGLISH_LEVELS)[number]
