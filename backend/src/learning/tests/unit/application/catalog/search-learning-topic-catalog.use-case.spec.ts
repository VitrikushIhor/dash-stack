import type { LearningTopicCatalogReaderPort } from '../../../../application/ports/catalog/learning-topic-catalog.reader.port';
import { SearchLearningTopicCatalogUseCase } from '../../../../application/use-cases/catalog/search-learning-topic-catalog.use-case';
import { LEARNING_TOPIC_CATALOG_SORT } from '../../../../domain/topics/learning-topic-catalog-search';

describe('SearchLearningTopicCatalogUseCase', () => {
  it('should_apply_public_catalog_defaults_and_return_the_reader_page', async () => {
    const page = { items: [], totalCount: 0, page: 1, pageSize: 20 };
    const reader: jest.Mocked<LearningTopicCatalogReaderPort> = {
      searchTopics: jest.fn().mockResolvedValue(page),
    };
    const useCase = new SearchLearningTopicCatalogUseCase(reader);

    await expect(useCase.execute({})).resolves.toEqual(page);
    expect(reader.searchTopics).toHaveBeenCalledWith({
      search: '',
      englishLevel: null,
      sort: LEARNING_TOPIC_CATALOG_SORT.NEWEST,
      page: 1,
      pageSize: 20,
    });
  });

  it('should_reject_search_over_two_hundred_graphemes', async () => {
    const reader: jest.Mocked<LearningTopicCatalogReaderPort> = {
      searchTopics: jest.fn(),
    };
    const useCase = new SearchLearningTopicCatalogUseCase(reader);

    await expect(useCase.execute({ search: '😀'.repeat(201) })).rejects.toThrow(
      'Search text cannot exceed 200 characters',
    );
    expect(reader.searchTopics).not.toHaveBeenCalled();
  });

  it('should_reject_page_sizes_over_fifty', async () => {
    const reader: jest.Mocked<LearningTopicCatalogReaderPort> = {
      searchTopics: jest.fn(),
    };
    const useCase = new SearchLearningTopicCatalogUseCase(reader);

    await expect(useCase.execute({ pageSize: 51 })).rejects.toThrow('Page size cannot exceed 50');
    expect(reader.searchTopics).not.toHaveBeenCalled();
  });

  it('should_reject_unknown_filter_values_and_invalid_pagination', async () => {
    const reader: jest.Mocked<LearningTopicCatalogReaderPort> = {
      searchTopics: jest.fn(),
    };
    const useCase = new SearchLearningTopicCatalogUseCase(reader);

    await expect(useCase.execute({ englishLevel: 'B7' })).rejects.toThrow(
      'English level filter is invalid',
    );
    await expect(useCase.execute({ sort: 'RANDOM' })).rejects.toThrow('Sort order is invalid');
    await expect(useCase.execute({ page: 0 })).rejects.toThrow('Page number is invalid');
    await expect(useCase.execute({ pageSize: 0 })).rejects.toThrow('Page size is invalid');
    expect(reader.searchTopics).not.toHaveBeenCalled();
  });
});
