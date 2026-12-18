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
  MyLearningPlatformRole,
} from '../../dto/platform-administration/learning-platform-role';

export interface LearningPlatformRoleManagementRepositoryPort {
  findRoleOfUser(userId: string): Promise<MyLearningPlatformRole>;
  listAssignments(
    command: ListLearningPlatformRoleAssignmentsCommand,
  ): Promise<LearningPlatformRoleAssignmentPage>;
  changeRole(command: ManageLearningPlatformRoleCommand): Promise<ManagedLearningPlatformRole>;
  revokeRole(command: RevokeLearningPlatformRoleCommand): Promise<ManagedLearningPlatformRole>;
  listAuditEvents(
    command: ListLearningPlatformAuditEventsCommand,
  ): Promise<LearningPlatformAuditEventPage>;
}
