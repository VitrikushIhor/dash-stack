import type { LearningEnglishLevel } from '../enums/learning-english-level';

export const LEARNING_TEST_COPY_SOURCE_SORT = {
  NEWEST: 'NEWEST',
  MOST_VIEWED: 'MOST_VIEWED',
  TITLE: 'TITLE',
} as const;

export type LearningTestCopySourceSort =
  (typeof LEARNING_TEST_COPY_SOURCE_SORT)[keyof typeof LEARNING_TEST_COPY_SOURCE_SORT];

export const LEARNING_TEST_COPY_SOURCE_LEVEL_FILTER = {
  A1: 'A1',
  A2: 'A2',
  B1: 'B1',
  B2: 'B2',
  C1: 'C1',
  C2: 'C2',
  NONE: 'NONE',
} as const satisfies Record<LearningEnglishLevel | 'NONE', string>;

export type LearningTestCopySourceLevelFilter =
  (typeof LEARNING_TEST_COPY_SOURCE_LEVEL_FILTER)[keyof typeof LEARNING_TEST_COPY_SOURCE_LEVEL_FILTER];

export const LEARNING_TEST_COPY_SOURCE_LIMITS = {
  FIRST_PAGE: 1,
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 50,
  MAX_SEARCH_GRAPHEMES: 200,
} as const;
