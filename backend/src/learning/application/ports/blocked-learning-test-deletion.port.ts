import type { DeleteBlockedLearningTestCommand } from '../commands/delete-blocked-learning-test.command';
import type { DeletedBlockedLearningTest } from '../dto/deleted-blocked-learning-test';

export interface BlockedLearningTestDeletionPort {
  deleteOwnedBlockedTest(
    command: DeleteBlockedLearningTestCommand,
  ): Promise<DeletedBlockedLearningTest>;
}
