import type { LearningTestCopySnapshot } from '../../domain/enums/learning-test-copy-snapshot';
import type { LearningEnglishLevel } from '../../domain/enums/learning-english-level';

export type LearningTestCopySource = {
  readonly testId: string;
  readonly snapshot: LearningTestCopySnapshot;
  readonly revision: number;
  readonly title: string;
  readonly description: string;
  readonly englishLevel: LearningEnglishLevel | null;
  readonly isOwnedByActor: boolean;
};

export type LearningTestCopySourceSearch = {
  readonly actorUserId: string;
  readonly search: string;
  readonly englishLevel: LearningEnglishLevel | 'NONE' | null;
  readonly sort: 'NEWEST' | 'MOST_VIEWED' | 'TITLE';
  readonly page: number;
  readonly pageSize: number;
};

export type LearningTestCopySourcesPage = {
  readonly items: readonly LearningTestCopySource[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
};

export interface LearningTestCopySourceReaderPort {
  searchCopySources(input: LearningTestCopySourceSearch): Promise<LearningTestCopySourcesPage>;
}
