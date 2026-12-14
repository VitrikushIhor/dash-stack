import type { LearningTestCopySourceReaderPort } from '../../../../application/ports/catalog/learning-test-copy-source.reader.port';
import { SearchLearningTestCopySourcesUseCase } from '../../../../application/use-cases/catalog/search-learning-test-copy-sources.use-case';

describe('SearchLearningTestCopySourcesUseCase', () => {
  it('should_apply_public_catalog_defaults_and_return_the_reader_page', async () => {
    const page = {
      items: [],
      totalCount: 0,
      page: 1,
      pageSize: 20,
    };
    const reader: jest.Mocked<LearningTestCopySourceReaderPort> = {
      searchCopySources: jest.fn().mockResolvedValue(page),
    };
    const useCase = new SearchLearningTestCopySourcesUseCase(reader);

    await expect(useCase.execute({ actorUserId: 'author-1' })).resolves.toEqual(page);
    expect(reader.searchCopySources).toHaveBeenCalledWith({
      actorUserId: 'author-1',
      search: '',
      englishLevel: null,
      sort: 'NEWEST',
      page: 1,
      pageSize: 20,
    });
  });

  it('should_reject_search_longer_than_two_hundred_graphemes', async () => {
    const reader: jest.Mocked<LearningTestCopySourceReaderPort> = {
      searchCopySources: jest.fn(),
    };
    const useCase = new SearchLearningTestCopySourcesUseCase(reader);

    await expect(
      useCase.execute({ actorUserId: 'author-1', search: '😀'.repeat(201) }),
    ).rejects.toThrow('Search text cannot exceed 200 characters');
    expect(reader.searchCopySources).not.toHaveBeenCalled();
  });

  it('should_reject_page_sizes_over_fifty', async () => {
    const reader: jest.Mocked<LearningTestCopySourceReaderPort> = {
      searchCopySources: jest.fn(),
    };
    const useCase = new SearchLearningTestCopySourcesUseCase(reader);

    await expect(useCase.execute({ actorUserId: 'author-1', pageSize: 51 })).rejects.toThrow(
      'Page size cannot exceed 50',
    );
    expect(reader.searchCopySources).not.toHaveBeenCalled();
  });

  it('should_reject_unknown_filter_values', async () => {
    const reader: jest.Mocked<LearningTestCopySourceReaderPort> = {
      searchCopySources: jest.fn(),
    };
    const useCase = new SearchLearningTestCopySourcesUseCase(reader);

    await expect(
      useCase.execute({
        actorUserId: 'author-1',
        englishLevel: 'B7',
      }),
    ).rejects.toThrow('English level filter is invalid');
    expect(reader.searchCopySources).not.toHaveBeenCalled();
  });

  it('should_map_invalid_sort_and_pagination_to_field_specific_errors', async () => {
    const reader: jest.Mocked<LearningTestCopySourceReaderPort> = {
      searchCopySources: jest.fn(),
    };
    const useCase = new SearchLearningTestCopySourcesUseCase(reader);

    await expect(useCase.execute({ actorUserId: 'author-1', sort: 'RANDOM' })).rejects.toThrow(
      'Sort order is invalid',
    );
    await expect(useCase.execute({ actorUserId: 'author-1', page: 0 })).rejects.toThrow(
      'Page number is invalid',
    );
    await expect(useCase.execute({ actorUserId: 'author-1', pageSize: 0 })).rejects.toThrow(
      'Page size is invalid',
    );
    expect(reader.searchCopySources).not.toHaveBeenCalled();
  });
});
