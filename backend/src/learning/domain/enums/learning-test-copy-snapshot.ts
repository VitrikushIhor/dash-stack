export const LEARNING_TEST_COPY_SNAPSHOT = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
} as const;

export type LearningTestCopySnapshot =
  (typeof LEARNING_TEST_COPY_SNAPSHOT)[keyof typeof LEARNING_TEST_COPY_SNAPSHOT];
