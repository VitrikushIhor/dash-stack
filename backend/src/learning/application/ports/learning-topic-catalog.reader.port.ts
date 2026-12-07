import type { LearningEnglishLevel } from '../../domain/enums/learning-english-level';

export type LearningTopicCatalogItem = {
  readonly topicId: string;
  readonly title: string;
  readonly description: string;
  readonly englishLevel: LearningEnglishLevel | null;
  readonly publishedAt: Date;
  readonly pageOpenCount: number;
};

export type LearningTopicCatalogSearch = {
  readonly search: string;
  readonly englishLevel: LearningEnglishLevel | 'NONE' | null;
  readonly sort: 'NEWEST' | 'MOST_VIEWED' | 'TITLE';
  readonly page: number;
  readonly pageSize: number;
};

export type LearningTopicCatalogPage = {
  readonly items: readonly LearningTopicCatalogItem[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
};

export interface LearningTopicCatalogReaderPort {
  searchTopics(input: LearningTopicCatalogSearch): Promise<LearningTopicCatalogPage>;
}
