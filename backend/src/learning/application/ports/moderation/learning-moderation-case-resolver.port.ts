import type { ResolveLearningModerationCaseCommand } from '../../commands/moderation/resolve-learning-moderation-case.command';
import type { ResolvedLearningModerationCase } from '../../dto/moderation/resolved-learning-moderation-case';

export interface LearningModerationCaseResolverPort {
  resolveCase(
    command: ResolveLearningModerationCaseCommand,
  ): Promise<ResolvedLearningModerationCase>;
}
