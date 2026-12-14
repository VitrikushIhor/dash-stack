import type { PurgeLearningContentCommand } from '../../commands/content-moderation/purge-learning-content.command';
import type { PurgedLearningContent } from '../../dto/content-moderation/purged-learning-content';

export interface LearningContentPurgePort {
  purge(command: PurgeLearningContentCommand): Promise<PurgedLearningContent>;
}
