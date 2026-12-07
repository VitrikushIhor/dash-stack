import type { LearningEnglishLevel } from '../../domain/enums/learning-english-level';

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
  readonly englishLevel: LearningEnglishLevel | 'NONE' | null;
  readonly sort: 'NEWEST' | 'MOST_VIEWED' | 'TITLE';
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
