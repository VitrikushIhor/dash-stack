import type { LearningOwnedTopicLibraryReaderPort } from '../../../../application/ports/catalog/learning-owned-topic-library.reader.port';
import { SearchLearningOwnedTopicLibraryUseCase } from '../../../../application/use-cases/catalog/search-learning-owned-topic-library.use-case';

describe('SearchLearningOwnedTopicLibraryUseCase', () => {
  it('should_apply_default_pagination_for_the_authenticated_owner', async () => {
    const expectedPage = { items: [], totalCount: 0, page: 1, pageSize: 20 };
    const reader: jest.Mocked<LearningOwnedTopicLibraryReaderPort> = {
      searchOwnedTopics: jest.fn().mockResolvedValue(expectedPage),
    };
    const useCase = new SearchLearningOwnedTopicLibraryUseCase(reader);

    const result = await useCase.execute({ actorUserId: 'owner-1' });

    expect(reader.searchOwnedTopics).toHaveBeenCalledWith({
      actorUserId: 'owner-1',
      page: 1,
      pageSize: 20,
    });
    expect(result).toBe(expectedPage);
  });

  it('should_reject_page_sizes_above_the_bounded_limit', async () => {
    const reader: jest.Mocked<LearningOwnedTopicLibraryReaderPort> = {
      searchOwnedTopics: jest.fn(),
    };
    const useCase = new SearchLearningOwnedTopicLibraryUseCase(reader);

    await expect(useCase.execute({ actorUserId: 'owner-1', pageSize: 51 })).rejects.toThrow(
      'Page size cannot exceed 50',
    );
    expect(reader.searchOwnedTopics).not.toHaveBeenCalled();
  });

  it('should_accept_the_maximum_bounded_page_size', async () => {
    const expectedPage = { items: [], totalCount: 0, page: 1, pageSize: 50 };
    const reader: jest.Mocked<LearningOwnedTopicLibraryReaderPort> = {
      searchOwnedTopics: jest.fn().mockResolvedValue(expectedPage),
    };
    const useCase = new SearchLearningOwnedTopicLibraryUseCase(reader);

    await expect(useCase.execute({ actorUserId: 'owner-1', pageSize: 50 })).resolves.toBe(
      expectedPage,
    );
    expect(reader.searchOwnedTopics).toHaveBeenCalledWith({
      actorUserId: 'owner-1',
      page: 1,
      pageSize: 50,
    });
  });

  it('should_reject_pages_outside_the_safe_offset_range', async () => {
    const reader: jest.Mocked<LearningOwnedTopicLibraryReaderPort> = {
      searchOwnedTopics: jest.fn(),
    };
    const useCase = new SearchLearningOwnedTopicLibraryUseCase(reader);

    await expect(
      useCase.execute({ actorUserId: 'owner-1', page: Number.MAX_SAFE_INTEGER }),
    ).rejects.toThrow('Page number is invalid');
    expect(reader.searchOwnedTopics).not.toHaveBeenCalled();
  });

  it('should_reject_a_non_positive_page_size', async () => {
    const reader: jest.Mocked<LearningOwnedTopicLibraryReaderPort> = {
      searchOwnedTopics: jest.fn(),
    };
    const useCase = new SearchLearningOwnedTopicLibraryUseCase(reader);

    await expect(useCase.execute({ actorUserId: 'owner-1', pageSize: 0 })).rejects.toThrow(
      'Page size is invalid',
    );
    expect(reader.searchOwnedTopics).not.toHaveBeenCalled();
  });

  it('should_reject_a_blank_actor', async () => {
    const reader: jest.Mocked<LearningOwnedTopicLibraryReaderPort> = {
      searchOwnedTopics: jest.fn(),
    };
    const useCase = new SearchLearningOwnedTopicLibraryUseCase(reader);

    await expect(useCase.execute({ actorUserId: '  ' })).rejects.toThrow(
      'Actor user ID is required',
    );
    expect(reader.searchOwnedTopics).not.toHaveBeenCalled();
  });
});
