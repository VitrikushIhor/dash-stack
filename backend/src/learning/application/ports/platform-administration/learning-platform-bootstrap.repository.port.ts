import type { LearningPlatformBootstrapResult } from '../../../domain/platform/learning-platform-bootstrap';

export interface LearningPlatformBootstrapRepositoryPort {
  bootstrapFirstPlatformAdmin(
    userId: string,
    reason: string,
  ): Promise<LearningPlatformBootstrapResult>;
}
