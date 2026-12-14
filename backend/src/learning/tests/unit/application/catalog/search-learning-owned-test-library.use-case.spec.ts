import type { LearningOwnedTestLibraryReaderPort } from '../../../../application/ports/catalog/learning-owned-test-library.reader.port';
import { SearchLearningOwnedTestLibraryUseCase } from '../../../../application/use-cases/catalog/search-learning-owned-test-library.use-case';

describe('SearchLearningOwnedTestLibraryUseCase', () => {
  it('should_apply_default_pagination_for_the_authenticated_owner', async () => {
    const expectedPage = { items: [], totalCount: 0, page: 1, pageSize: 20 };
    const reader: jest.Mocked<LearningOwnedTestLibraryReaderPort> = {
      searchOwnedTests: jest.fn().mockResolvedValue(expectedPage),
    };
    const useCase = new SearchLearningOwnedTestLibraryUseCase(reader);

    const result = await useCase.execute({ actorUserId: 'owner-1' });

    expect(reader.searchOwnedTests).toHaveBeenCalledWith({
      actorUserId: 'owner-1',
      page: 1,
      pageSize: 20,
    });
    expect(result).toBe(expectedPage);
  });

  it('should_reject_pages_larger_than_the_safe_offset_range', async () => {
    const reader: jest.Mocked<LearningOwnedTestLibraryReaderPort> = {
      searchOwnedTests: jest.fn(),
    };
    const useCase = new SearchLearningOwnedTestLibraryUseCase(reader);

    await expect(
      useCase.execute({ actorUserId: 'owner-1', page: Number.MAX_SAFE_INTEGER }),
    ).rejects.toThrow('Page number is invalid');
    expect(reader.searchOwnedTests).not.toHaveBeenCalled();
  });
});
