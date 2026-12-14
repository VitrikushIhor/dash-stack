import type { LearningPlatformBootstrapResult } from '../../../domain/platform/learning-platform-bootstrap';
import type { BootstrapLearningPlatformAdminCommand } from '../../commands/platform-administration/bootstrap-learning-platform-admin.command';
import type { LearningPlatformBootstrapRepositoryPort } from '../../ports/platform-administration/learning-platform-bootstrap.repository.port';

export class BootstrapLearningPlatformAdminUseCase {
  constructor(private readonly repository: LearningPlatformBootstrapRepositoryPort) {}

  execute(
    command: BootstrapLearningPlatformAdminCommand,
  ): Promise<LearningPlatformBootstrapResult> {
    return this.repository.bootstrapFirstPlatformAdmin(command.userId, command.reason);
  }
}
