import type { LearningPlatformRole } from '../../../domain/platform/learning-platform-role';

export type ManagedLearningPlatformRole = {
  readonly role: LearningPlatformRole | null;
  readonly revision: number | null;
  readonly changed: boolean;
};

export type MyLearningPlatformRole = {
  readonly role: LearningPlatformRole | null;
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

export type LearningPlatformAuditEventSummary = {
  readonly id: string;
  readonly actorKey: string;
  readonly action: string;
  readonly targetKind: string;
  readonly targetId: string;
  readonly reason: string;
  readonly occurredAt: Date;
  readonly expiresAt: Date;
  readonly caseId: string | null;
};

export type LearningPlatformAuditEventPage = {
  readonly events: readonly LearningPlatformAuditEventSummary[];
  readonly endCursor: string | null;
  readonly hasNextPage: boolean;
};
