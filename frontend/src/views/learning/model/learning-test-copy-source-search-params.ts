import { parseAsInteger, parseAsString, parseAsStringEnum } from 'nuqs/server'

export const learningTestCopySourceEnglishLevels = [
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
  'NONE',
] as const

export const learningTestCopySourceSorts = [
  'NEWEST',
  'MOST_VIEWED',
  'TITLE',
] as const

export const learningTestCopySourceSnapshots = ['DRAFT', 'PUBLISHED'] as const

export type LearningTestCopySourceEnglishLevel =
  (typeof learningTestCopySourceEnglishLevels)[number]
export type LearningTestCopySourceSort =
  (typeof learningTestCopySourceSorts)[number]
export type LearningTestCopySourceSnapshot =
  (typeof learningTestCopySourceSnapshots)[number]

export type LearningTestCopySourceFilters = {
  search: string
  englishLevel: LearningTestCopySourceEnglishLevel | null
  sort: LearningTestCopySourceSort
  page: number
}

export const learningTestCopySourceSearchParams = {
  search: parseAsString.withDefault(''),
  englishLevel: parseAsStringEnum([...learningTestCopySourceEnglishLevels]),
  sort: parseAsStringEnum([...learningTestCopySourceSorts]).withDefault(
    'NEWEST'
  ),
  page: parseAsInteger.withDefault(1),
  sourceTestId: parseAsString,
  sourceSnapshot: parseAsStringEnum([...learningTestCopySourceSnapshots]),
  sourceRevision: parseAsInteger,
}
