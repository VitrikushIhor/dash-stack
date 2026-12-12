import type { LearningPlatformRole } from '../../domain/platform/learning-platform-role';

export type ManagedLearningPlatformRole = {
  readonly role: LearningPlatformRole | null;
  readonly revision: number | null;
  readonly changed: boolean;
};

export type LearningPlatformRoleAssignmentSummary = {
  readonly userId: string;
  readonly role: LearningPlatformRole;
  readonly revision: number;
};

export type LearningPlatformRoleAssignmentPage = {
  readonly assignments: readonly LearningPlatformRoleAssignmentSummary[];
  readonly endCursor: string | null;
  readonly hasNextPage: boolean;
};
