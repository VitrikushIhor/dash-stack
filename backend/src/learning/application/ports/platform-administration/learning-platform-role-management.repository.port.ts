import type {
  ListLearningPlatformAuditEventsCommand,
  ListLearningPlatformRoleAssignmentsCommand,
  ManageLearningPlatformRoleCommand,
  RevokeLearningPlatformRoleCommand,
} from '../../commands/platform-administration/manage-learning-platform-role.command';
import type {
  LearningPlatformAuditEventPage,
  LearningPlatformRoleAssignmentPage,
  ManagedLearningPlatformRole,
} from '../../dto/platform-administration/learning-platform-role';

export interface LearningPlatformRoleManagementRepositoryPort {
  listAssignments(
    command: ListLearningPlatformRoleAssignmentsCommand,
  ): Promise<LearningPlatformRoleAssignmentPage>;
  changeRole(command: ManageLearningPlatformRoleCommand): Promise<ManagedLearningPlatformRole>;
  revokeRole(command: RevokeLearningPlatformRoleCommand): Promise<ManagedLearningPlatformRole>;
  listAuditEvents(
    command: ListLearningPlatformAuditEventsCommand,
  ): Promise<LearningPlatformAuditEventPage>;
}
