import type { LearningTestCatalogReaderPort } from '../../../../application/ports/catalog/learning-test-catalog.reader.port';
import { SearchLearningTestCatalogUseCase } from '../../../../application/use-cases/catalog/search-learning-test-catalog.use-case';
import { LEARNING_TEST_CATALOG_SORT } from '../../../../domain/tests/learning-test-catalog-search';

describe('SearchLearningTestCatalogUseCase', () => {
  it('should_apply_public_catalog_defaults_and_return_the_reader_page', async () => {
    const expectedPage = {
      items: [],
      totalCount: 0,
      page: 1,
      pageSize: 20,
    };
    const reader: jest.Mocked<LearningTestCatalogReaderPort> = {
      searchTests: jest.fn().mockResolvedValue(expectedPage),
    };
    const useCase = new SearchLearningTestCatalogUseCase(reader);

    const result = await useCase.execute({});

    expect(reader.searchTests).toHaveBeenCalledWith({
      search: '',
      englishLevel: null,
      sort: LEARNING_TEST_CATALOG_SORT.NEWEST,
      page: 1,
      pageSize: 20,
    });
    expect(result).toBe(expectedPage);
  });

  it('should_reject_a_search_longer_than_the_catalog_limit', async () => {
    const reader: jest.Mocked<LearningTestCatalogReaderPort> = {
      searchTests: jest.fn(),
    };
    const useCase = new SearchLearningTestCatalogUseCase(reader);

    await expect(useCase.execute({ search: 'a'.repeat(201) })).rejects.toThrow(
      'Search text cannot exceed 200 characters',
    );
    expect(reader.searchTests).not.toHaveBeenCalled();
  });
});
