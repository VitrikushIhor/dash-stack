import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type {
  BlockedLearningTestDeletionPort,
  DeleteBlockedLearningTestCommand,
  DeletedBlockedLearningTest,
} from '../ports/blocked-learning-test-deletion.port';

export class DeleteBlockedLearningTestUseCase {
  constructor(private readonly deletion: BlockedLearningTestDeletionPort) {}

  execute(command: DeleteBlockedLearningTestCommand): Promise<DeletedBlockedLearningTest> {
    if (!command.actorUserId) {
      throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
    }
    if (!command.testId || command.testId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_TEST_ID);
    }
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        command.operationId,
      )
    ) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID);
    }
    return this.deletion.deleteOwnedBlockedTest(command);
  }
}
