export const QUESTION_KIND = {
  SINGLE_CHOICE: 'SINGLE_CHOICE',
  MULTIPLE_CHOICE: 'MULTIPLE_CHOICE',
  TEXT: 'TEXT',
  GAPS: 'GAPS',
} as const

export const GAP_MODE = {
  TEXT: 'TEXT',
  SELECT: 'SELECT',
} as const

export const CHOICE_OPTION_LIMITS = {
  MIN: 2,
  MAX: 10,
} as const

export const GAP_LIMITS = {
  MIN: 1,
  MAX: 20,
} as const

export const LEARNING_TEXT_LIMITS = {
  PROMPT_GRAPHEMES: 10_000,
  EXPLANATION_GRAPHEMES: 10_000,
  OPTION_GRAPHEMES: 1_000,
} as const
