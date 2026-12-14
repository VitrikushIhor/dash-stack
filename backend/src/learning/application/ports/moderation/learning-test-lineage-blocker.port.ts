import type { BlockLearningTestLineageCommand } from '../../commands/moderation/block-learning-test-lineage.command';
import type { BlockedLearningTestLineage } from '../../dto/moderation/blocked-learning-test-lineage';

export interface LearningTestLineageBlockerPort {
  blockTestLineage(command: BlockLearningTestLineageCommand): Promise<BlockedLearningTestLineage>;
}
