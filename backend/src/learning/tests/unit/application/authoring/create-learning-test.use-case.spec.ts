import { NotFoundException } from '../../../../../common/exceptions/domain.exception';
import type { LearningTestCreationRepositoryPort } from '../../../../application/ports/authoring/learning-test-creation.repository.port';
import { CreateLearningTestUseCase } from '../../../../application/use-cases/authoring/create-learning-test.use-case';

describe('CreateLearningTestUseCase', () => {
  let repository: jest.Mocked<LearningTestCreationRepositoryPort>;
  let useCase: CreateLearningTestUseCase;

  beforeEach(() => {
    repository = { createOwnedTest: jest.fn() };
    useCase = new CreateLearningTestUseCase(repository);
  });

  it('should_forward_the_authenticated_actor_and_return_the_created_resource', async () => {
    const created = { testId: 'test-1', revision: 0 };
    repository.createOwnedTest.mockResolvedValue(created);

    const result = await useCase.execute({ actorUserId: 'owner-1' });

    expect(repository.createOwnedTest).toHaveBeenCalledTimes(1);
    expect(repository.createOwnedTest).toHaveBeenCalledWith({ actorUserId: 'owner-1' });
    expect(result).toBe(created);
  });

  it.each([
    { reason: 'missing_author', error: new NotFoundException('Author not found') },
    { reason: 'storage_failure', error: new Error('Database unavailable') },
  ])('should_propagate_the_original_error_when_repository_reports_$reason', async ({ error }) => {
    repository.createOwnedTest.mockRejectedValue(error);

    await expect(useCase.execute({ actorUserId: 'owner-1' })).rejects.toBe(error);
    expect(repository.createOwnedTest).toHaveBeenCalledTimes(1);
  });
});
