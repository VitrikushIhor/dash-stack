import type { ResolveLearningModerationCaseCommand } from '../../commands/content-moderation/resolve-learning-moderation-case.command';
import type { ResolvedLearningModerationCase } from '../../dto/content-moderation/resolved-learning-moderation-case';

export interface LearningModerationCaseResolverPort {
  resolveCase(
    command: ResolveLearningModerationCaseCommand,
  ): Promise<ResolvedLearningModerationCase>;
}
