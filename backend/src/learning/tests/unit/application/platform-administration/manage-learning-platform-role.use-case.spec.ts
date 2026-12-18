import type { ManageLearningPlatformRoleInput } from '../../../../application/commands/platform-administration/manage-learning-platform-role.command';
import { ManageLearningPlatformRoleUseCase } from '../../../../application/use-cases/platform-administration/manage-learning-platform-role.use-case';
import type { LearningPlatformRoleManagementRepositoryPort } from '../../../../application/ports/platform-administration/learning-platform-role-management.repository.port';

describe('ManageLearningPlatformRoleUseCase', () => {
  const command: ManageLearningPlatformRoleInput = {
    actorUserId: 'admin-1',
    targetUserId: 'user-2',
    role: 'MODERATOR',
    expectedRevision: null,
    reason: 'Approved moderator appointment',
    confirmation: 'CONFIRM_PLATFORM_ROLE_CHANGE',
    idempotencyKey: 'fa323cf9-c5bb-4386-9887-2b1a9f39381e',
    requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
  };

  const repository: jest.Mocked<LearningPlatformRoleManagementRepositoryPort> = {
    findRoleOfUser: jest.fn(),
    listAssignments: jest.fn(),
    listAuditEvents: jest.fn(),
    changeRole: jest.fn(),
    revokeRole: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it('should_require_explicit_confirmation_before_role_changes', async () => {
    const useCase = new ManageLearningPlatformRoleUseCase(repository);

    await expect(useCase.change({ ...command, confirmation: 'CONFIRM' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(repository.changeRole).not.toHaveBeenCalled();
  });

  it('should_reject_invalid_reason_and_operation_id_before_persistence', async () => {
    const useCase = new ManageLearningPlatformRoleUseCase(repository);

    await expect(useCase.change({ ...command, reason: '  ' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await expect(
      useCase.change({ ...command, idempotencyKey: 'not-a-uuid' }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(repository.changeRole).not.toHaveBeenCalled();
  });

  it('should_forward_a_valid_audited_role_change', async () => {
    repository.changeRole.mockResolvedValue({ role: 'MODERATOR', revision: 0, changed: true });
    const useCase = new ManageLearningPlatformRoleUseCase(repository);

    await expect(useCase.change(command)).resolves.toEqual({
      role: 'MODERATOR',
      revision: 0,
      changed: true,
    });
    const { confirmation: _confirmation, ...repositoryCommand } = command;
    expect(repository.changeRole).toHaveBeenCalledWith(repositoryCommand);
  });

  it('should_reject_unbounded_or_invalid_role_assignment_pages', async () => {
    const useCase = new ManageLearningPlatformRoleUseCase(repository);

    await expect(
      useCase.list({ actorUserId: 'admin-1', first: 101, afterUserId: null }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(repository.listAssignments).not.toHaveBeenCalled();
  });

  it('should_forward_a_valid_role_assignment_page_request', async () => {
    const page = { assignments: [], endCursor: null, hasNextPage: false };
    repository.listAssignments.mockResolvedValue(page);
    const useCase = new ManageLearningPlatformRoleUseCase(repository);

    await expect(
      useCase.list({ actorUserId: 'admin-1', first: 20, afterUserId: 'user-1' }),
    ).resolves.toEqual(page);
    expect(repository.listAssignments).toHaveBeenCalledWith({
      actorUserId: 'admin-1',
      first: 20,
      afterUserId: 'user-1',
    });
  });

  it('should_validate_and_forward_bounded_audit_event_pages', async () => {
    const page = { events: [], endCursor: null, hasNextPage: false };
    repository.listAuditEvents.mockResolvedValue(page);
    const useCase = new ManageLearningPlatformRoleUseCase(repository);

    await expect(
      useCase.listAuditEvents({ actorUserId: 'admin-1', first: 20, afterCursor: null }),
    ).resolves.toEqual(page);
    expect(repository.listAuditEvents).toHaveBeenCalledWith({
      actorUserId: 'admin-1',
      first: 20,
      afterCursor: null,
    });
    await expect(
      useCase.listAuditEvents({ actorUserId: 'admin-1', first: 101, afterCursor: null }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});
