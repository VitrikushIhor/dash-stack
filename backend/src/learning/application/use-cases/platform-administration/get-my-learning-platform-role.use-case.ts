import type { GetMyLearningPlatformRoleQuery } from '../../commands/platform-administration/get-my-learning-platform-role.query';
import type { MyLearningPlatformRole } from '../../dto/platform-administration/learning-platform-role';
import type { LearningPlatformRoleManagementRepositoryPort } from '../../ports/platform-administration/learning-platform-role-management.repository.port';

export class GetMyLearningPlatformRoleUseCase {
  constructor(private readonly repository: LearningPlatformRoleManagementRepositoryPort) {}

  execute(query: GetMyLearningPlatformRoleQuery): Promise<MyLearningPlatformRole> {
    return this.repository.findRoleOfUser(query.actorUserId);
  }
}
