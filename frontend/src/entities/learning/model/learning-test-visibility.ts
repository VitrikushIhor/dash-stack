export const LEARNING_TEST_VISIBILITY = {
  PRIVATE: 'PRIVATE',
  UNLISTED: 'UNLISTED',
  PUBLIC: 'PUBLIC',
} as const

export type LearningTestVisibility =
  (typeof LEARNING_TEST_VISIBILITY)[keyof typeof LEARNING_TEST_VISIBILITY]

export const LEARNING_TEST_VISIBILITY_LABEL = {
  PRIVATE: 'Private',
  UNLISTED: 'Unlisted',
  PUBLIC: 'Public',
} as const satisfies Record<LearningTestVisibility, string>
