import type { BlockLearningTestLineageRequest } from '../../../../application/commands/content-moderation/block-learning-test-lineage.command';
import type { LearningTestLineageBlockerPort } from '../../../../application/ports/content-moderation/learning-test-lineage-blocker.port';
import { BlockLearningTestLineageUseCase } from '../../../../application/use-cases/content-moderation/block-learning-test-lineage.use-case';

describe('BlockLearningTestLineageUseCase', () => {
  const command: BlockLearningTestLineageRequest = {
    actorUserId: 'moderator-1',
    testId: 'test-1',
    expectedScopeRevision: 9,
    reason: 'Policy violation confirmed',
    confirmation: 'CONFIRM_LEARNING_LINEAGE_BLOCK',
    idempotencyKey: 'fa323cf9-c5bb-4386-9887-2b1a9f39381e',
    requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
  };
  const blocker: jest.Mocked<LearningTestLineageBlockerPort> = {
    blockTestLineage: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it('should_require_explicit_confirmation_before_blocking_a_lineage', async () => {
    const useCase = new BlockLearningTestLineageUseCase(blocker);

    await expect(useCase.execute({ ...command, confirmation: 'CONFIRM' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(blocker.blockTestLineage).not.toHaveBeenCalled();
  });

  it('should_reject_stale_revision_and_invalid_operation_identifiers_before_persistence', async () => {
    const useCase = new BlockLearningTestLineageUseCase(blocker);

    await expect(useCase.execute({ ...command, expectedScopeRevision: -1 })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await expect(
      useCase.execute({ ...command, idempotencyKey: 'not-a-uuid' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(blocker.blockTestLineage).not.toHaveBeenCalled();
  });

  it('should_forward_a_valid_confirmed_block_command', async () => {
    const result = {
      caseId: 'case-1',
      rootLineageId: 'lineage-root-1',
      scopeRevision: 9,
      affectedTestCount: 3,
    };
    blocker.blockTestLineage.mockResolvedValue(result);
    const useCase = new BlockLearningTestLineageUseCase(blocker);

    await expect(useCase.execute(command)).resolves.toEqual(result);
    const { confirmation: _confirmation, ...repositoryCommand } = command;
    expect(blocker.blockTestLineage).toHaveBeenCalledWith(repositoryCommand);
  });
});
