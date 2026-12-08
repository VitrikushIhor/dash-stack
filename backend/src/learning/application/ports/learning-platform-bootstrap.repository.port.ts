export type LearningPlatformBootstrapResult = 'bootstrapped' | 'already_bootstrapped';

export interface LearningPlatformBootstrapRepositoryPort {
  bootstrapFirstPlatformAdmin(
    userId: string,
    reason: string,
  ): Promise<LearningPlatformBootstrapResult>;
}
