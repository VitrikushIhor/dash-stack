import { GetMyLearningPlatformRoleUseCase } from '../../../../application/use-cases/platform-administration/get-my-learning-platform-role.use-case';
import type { LearningPlatformRoleManagementRepositoryPort } from '../../../../application/ports/platform-administration/learning-platform-role-management.repository.port';

describe('GetMyLearningPlatformRoleUseCase', () => {
  const repository: jest.Mocked<LearningPlatformRoleManagementRepositoryPort> = {
    findRoleOfUser: jest.fn(),
    listAssignments: jest.fn(),
    listAuditEvents: jest.fn(),
    changeRole: jest.fn(),
    revokeRole: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it('should_return_the_role_assigned_to_the_signed_in_user', async () => {
    repository.findRoleOfUser.mockResolvedValue({ role: 'SENIOR_MODERATOR' });
    const useCase = new GetMyLearningPlatformRoleUseCase(repository);

    await expect(useCase.execute({ actorUserId: 'user-1' })).resolves.toEqual({
      role: 'SENIOR_MODERATOR',
    });
    expect(repository.findRoleOfUser).toHaveBeenCalledWith('user-1');
  });

  it('should_return_no_role_when_the_signed_in_user_has_none', async () => {
    repository.findRoleOfUser.mockResolvedValue({ role: null });
    const useCase = new GetMyLearningPlatformRoleUseCase(repository);

    await expect(useCase.execute({ actorUserId: 'user-2' })).resolves.toEqual({ role: null });
    expect(repository.findRoleOfUser).toHaveBeenCalledWith('user-2');
  });
});
