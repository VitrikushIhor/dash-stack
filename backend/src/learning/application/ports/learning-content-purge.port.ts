import type { PurgeLearningContentCommand } from '../commands/purge-learning-content.command';
import type { PurgedLearningContent } from '../dto/purged-learning-content';

export interface LearningContentPurgePort {
  purge(command: PurgeLearningContentCommand): Promise<PurgedLearningContent>;
}
