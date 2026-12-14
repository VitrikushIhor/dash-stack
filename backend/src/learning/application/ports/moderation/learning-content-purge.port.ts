import type { PurgeLearningContentCommand } from '../../commands/moderation/purge-learning-content.command';
import type { PurgedLearningContent } from '../../dto/moderation/purged-learning-content';

export interface LearningContentPurgePort {
  purge(command: PurgeLearningContentCommand): Promise<PurgedLearningContent>;
}
