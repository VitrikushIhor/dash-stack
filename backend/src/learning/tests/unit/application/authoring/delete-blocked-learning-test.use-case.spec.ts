import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import type { BlockedLearningTestDeletionPort } from '../../../../application/ports/authoring/blocked-learning-test-deletion.port';
import { DeleteBlockedLearningTestUseCase } from '../../../../application/use-cases/authoring/delete-blocked-learning-test.use-case';

describe('DeleteBlockedLearningTestUseCase', () => {
  const deleteOwnedBlockedTest: jest.MockedFunction<
    BlockedLearningTestDeletionPort['deleteOwnedBlockedTest']
  > = jest.fn();
  const useCase = new DeleteBlockedLearningTestUseCase({ deleteOwnedBlockedTest });
  const input = {
    actorUserId: 'owner-1',
    testId: 'test-1',
    operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
  };

  beforeEach(() => jest.clearAllMocks());

  it('should_return_only_deletion_metadata_for_a_valid_request', async () => {
    const result = { testId: input.testId, deletedAt: new Date('2026-12-08T10:00:00Z') };
    deleteOwnedBlockedTest.mockResolvedValue(result);

    await expect(useCase.execute(input)).resolves.toEqual(result);
    expect(deleteOwnedBlockedTest).toHaveBeenCalledWith(input);
  });

  it.each([
    [{ ...input, actorUserId: '' }, LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED],
    [{ ...input, testId: '' }, LEARNING_ERRORS.INVALID_TEST_ID],
    [{ ...input, operationId: 'invalid' }, LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID],
  ])('should_reject_invalid_deletion_input', (command, message) => {
    expect(() => useCase.execute(command)).toThrow(message);
    expect(deleteOwnedBlockedTest).not.toHaveBeenCalled();
  });
});
