import type { LearningEnglishLevel } from '../../../domain/enums/learning-english-level';
import type {
  LearningTestCatalogLevelFilter,
  LearningTestCatalogSort,
} from '../../../domain/tests/learning-test-catalog-search';

export type LearningTestCatalogItem = {
  readonly testId: string;
  readonly title: string;
  readonly description: string;
  readonly englishLevel: LearningEnglishLevel | null;
  readonly publishedAt: Date;
  readonly pageOpenCount: number;
};

export type LearningTestCatalogSearch = {
  readonly search: string;
  readonly englishLevel: LearningTestCatalogLevelFilter | null;
  readonly sort: LearningTestCatalogSort;
  readonly page: number;
  readonly pageSize: number;
};

export type LearningTestCatalogPage = {
  readonly items: readonly LearningTestCatalogItem[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
};

export interface LearningTestCatalogReaderPort {
  searchTests(input: LearningTestCatalogSearch): Promise<LearningTestCatalogPage>;
}
