import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type { DeleteBlockedLearningTestCommand } from '../../commands/authoring/delete-blocked-learning-test.command';
import type { DeletedBlockedLearningTest } from '../../dto/authoring/deleted-blocked-learning-test';
import type { BlockedLearningTestDeletionPort } from '../../ports/authoring/blocked-learning-test-deletion.port';
import { isLearningOperationId, isValidLearningId } from '../../validation/learning-command-fields';

function validateDeleteCommand(command: DeleteBlockedLearningTestCommand): void {
  if (!command.actorUserId) {
    throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
  }
  if (!isValidLearningId(command.testId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_TEST_ID);
  }
  if (!isLearningOperationId(command.operationId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
  }
}

export class DeleteBlockedLearningTestUseCase {
  constructor(private readonly deletion: BlockedLearningTestDeletionPort) {}

  execute(command: DeleteBlockedLearningTestCommand): Promise<DeletedBlockedLearningTest> {
    validateDeleteCommand(command);
    return this.deletion.deleteOwnedBlockedTest(command);
  }
}
