import type { ResolveLearningModerationCaseCommand } from '../commands/resolve-learning-moderation-case.command';
import type { ResolvedLearningModerationCase } from '../dto/resolved-learning-moderation-case';

export interface LearningModerationCaseResolverPort {
  resolveCase(
    command: ResolveLearningModerationCaseCommand,
  ): Promise<ResolvedLearningModerationCase>;
}
