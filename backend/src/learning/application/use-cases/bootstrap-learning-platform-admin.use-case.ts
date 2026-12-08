import type {
  LearningPlatformBootstrapRepositoryPort,
  LearningPlatformBootstrapResult,
} from '../ports/learning-platform-bootstrap.repository.port';

export interface BootstrapLearningPlatformAdminCommand {
  readonly userId: string;
  readonly reason: string;
}

export class BootstrapLearningPlatformAdminUseCase {
  constructor(private readonly repository: LearningPlatformBootstrapRepositoryPort) {}

  execute(
    command: BootstrapLearningPlatformAdminCommand,
  ): Promise<LearningPlatformBootstrapResult> {
    return this.repository.bootstrapFirstPlatformAdmin(command.userId, command.reason);
  }
}
