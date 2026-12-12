import type { BlockLearningTestLineageCommand } from '../commands/block-learning-test-lineage.command';
import type { BlockedLearningTestLineage } from '../dto/blocked-learning-test-lineage';

export interface LearningTestLineageBlockerPort {
  blockTestLineage(command: BlockLearningTestLineageCommand): Promise<BlockedLearningTestLineage>;
}
