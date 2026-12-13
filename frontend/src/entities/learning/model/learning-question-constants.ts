export const QUESTION_KIND = {
  SINGLE_CHOICE: 'SINGLE_CHOICE',
  MULTIPLE_CHOICE: 'MULTIPLE_CHOICE',
  TEXT: 'TEXT',
  GAPS: 'GAPS',
  MATCHING: 'MATCHING',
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

// Mirrors backend DOCUMENT_LIMITS for every rich-text document.
export const LEARNING_DOCUMENT_LIMITS = {
  MAX_SERIALIZED_SIZE_BYTES: 1_048_576, // 1 MiB (UTF-8)
  MAX_NODES: 10_000,
} as const

export const MATCHING_LIMITS = {
  MIN_PAIRS: 2,
  MAX_PAIRS: 20,
} as const

export const MATCHING_SIDE = {
  LEFT: 'left',
  RIGHT: 'right',
} as const

export const MATCHING_DEFAULT_PROMPT = 'Match the pairs'

export const INLINE_MARK = {
  BOLD: 'bold',
  ITALIC: 'italic',
  UNDERLINE: 'underline',
} as const

export const MAX_INLINE_MARKS = Object.keys(INLINE_MARK).length

export const MAX_LEARNING_GROUPS = 20
export const MAX_LEARNING_QUESTIONS = 100
