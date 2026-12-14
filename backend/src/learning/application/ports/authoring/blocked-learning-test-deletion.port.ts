import type { DeleteBlockedLearningTestCommand } from '../../commands/authoring/delete-blocked-learning-test.command';
import type { DeletedBlockedLearningTest } from '../../dto/authoring/deleted-blocked-learning-test';

export interface BlockedLearningTestDeletionPort {
  deleteOwnedBlockedTest(
    command: DeleteBlockedLearningTestCommand,
  ): Promise<DeletedBlockedLearningTest>;
}
