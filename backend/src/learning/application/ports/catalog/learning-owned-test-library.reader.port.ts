import type { LearningEnglishLevel } from '../../../domain/enums/learning-english-level';
import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';

export type LearningOwnedTestLibrarySearch = {
  readonly actorUserId: string;
  readonly page: number;
  readonly pageSize: number;
};

export type LearningOwnedTestLibraryItem = {
  readonly testId: string;
  readonly title: string;
  readonly description: string;
  readonly englishLevel: LearningEnglishLevel | null;
  readonly visibility: LearningTestVisibility | null;
  readonly publishedAt: Date | null;
  readonly updatedAt: Date;
  readonly pageOpenCount: number;
};

export type LearningOwnedTestLibraryPage = {
  readonly items: readonly LearningOwnedTestLibraryItem[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
};

export interface LearningOwnedTestLibraryReaderPort {
  searchOwnedTests(input: LearningOwnedTestLibrarySearch): Promise<LearningOwnedTestLibraryPage>;
}
