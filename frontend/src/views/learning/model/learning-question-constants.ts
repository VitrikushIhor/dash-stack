export const QUESTION_KIND = {
  SINGLE_CHOICE: 'SINGLE_CHOICE',
  MULTIPLE_CHOICE: 'MULTIPLE_CHOICE',
  TEXT: 'TEXT',
} as const

export const CHOICE_OPTION_LIMITS = {
  MIN: 2,
  MAX: 10,
} as const
