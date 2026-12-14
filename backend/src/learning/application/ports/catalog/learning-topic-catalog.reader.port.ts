import type { LearningEnglishLevel } from '../../../domain/enums/learning-english-level';
import type {
  LearningTopicCatalogLevelFilter,
  LearningTopicCatalogSort,
} from '../../../domain/topics/learning-topic-catalog-search';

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
  readonly englishLevel: LearningTopicCatalogLevelFilter | null;
  readonly sort: LearningTopicCatalogSort;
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
