export type SearchLearningTopicCatalogCommand = {
  readonly search?: string;
  readonly englishLevel?: string | null;
  readonly sort?: string;
  readonly page?: number;
  readonly pageSize?: number;
};
