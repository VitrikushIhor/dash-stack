import type { BlockLearningTestLineageCommand } from '../../commands/content-moderation/block-learning-test-lineage.command';
import type { BlockedLearningTestLineage } from '../../dto/content-moderation/blocked-learning-test-lineage';

export interface LearningTestLineageBlockerPort {
  blockTestLineage(command: BlockLearningTestLineageCommand): Promise<BlockedLearningTestLineage>;
}
