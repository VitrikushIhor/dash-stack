import type { LearningPlatformRole } from '../../../../learning/domain/platform/learning-platform-role';

export interface PlatformRoleRepositoryPort {
  findByUserId(userId: string): Promise<LearningPlatformRole | null>;
}
