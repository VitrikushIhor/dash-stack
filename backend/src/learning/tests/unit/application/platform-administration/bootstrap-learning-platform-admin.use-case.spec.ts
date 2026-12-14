import { BootstrapLearningPlatformAdminUseCase } from '../../../../application/use-cases/platform-administration/bootstrap-learning-platform-admin.use-case';
import type { LearningPlatformBootstrapRepositoryPort } from '../../../../application/ports/platform-administration/learning-platform-bootstrap.repository.port';

describe('BootstrapLearningPlatformAdminUseCase', () => {
  it('should_bootstrap_the_explicit_existing_account', async () => {
    const repository: jest.Mocked<LearningPlatformBootstrapRepositoryPort> = {
      bootstrapFirstPlatformAdmin: jest.fn().mockResolvedValue('bootstrapped'),
    };
    const useCase = new BootstrapLearningPlatformAdminUseCase(repository);

    await expect(
      useCase.execute({ userId: 'selected-user-id', reason: 'Approved initial moderation access' }),
    ).resolves.toBe('bootstrapped');
    expect(repository.bootstrapFirstPlatformAdmin).toHaveBeenCalledWith(
      'selected-user-id',
      'Approved initial moderation access',
    );
  });

  it('should_return_idempotent_completion_without_reassigning_an_account', async () => {
    const repository: jest.Mocked<LearningPlatformBootstrapRepositoryPort> = {
      bootstrapFirstPlatformAdmin: jest.fn().mockResolvedValue('already_bootstrapped'),
    };
    const useCase = new BootstrapLearningPlatformAdminUseCase(repository);

    await expect(
      useCase.execute({ userId: 'selected-user-id', reason: 'Retry after lost command response' }),
    ).resolves.toBe('already_bootstrapped');
  });
});
