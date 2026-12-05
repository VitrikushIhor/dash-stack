export const LEARNING_TEST_VISIBILITY = {
  PRIVATE: 'PRIVATE',
  PUBLIC: 'PUBLIC',
  UNLISTED: 'UNLISTED',
} as const;

export type LearningTestVisibility =
  (typeof LEARNING_TEST_VISIBILITY)[keyof typeof LEARNING_TEST_VISIBILITY];
