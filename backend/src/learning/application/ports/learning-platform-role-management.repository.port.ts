export const LEARNING_PLATFORM_ROLES = ['MODERATOR', 'SENIOR_MODERATOR', 'PLATFORM_ADMIN'] as const;

export type LearningPlatformRole = (typeof LEARNING_PLATFORM_ROLES)[number];

export interface ManageLearningPlatformRoleCommand {
  readonly actorUserId: string;
  readonly targetUserId: string;
  readonly role: LearningPlatformRole;
  readonly expectedRevision: number | null;
  readonly reason: string;
  readonly idempotencyKey: string;
  readonly requestId: string;
}

export interface RevokeLearningPlatformRoleCommand {
  readonly actorUserId: string;
  readonly targetUserId: string;
  readonly expectedRevision: number;
  readonly reason: string;
  readonly idempotencyKey: string;
  readonly requestId: string;
}

export interface ManagedLearningPlatformRole {
  readonly role: LearningPlatformRole | null;
  readonly revision: number | null;
  readonly changed: boolean;
}

export interface LearningPlatformRoleAssignmentSummary {
  readonly userId: string;
  readonly role: LearningPlatformRole;
  readonly revision: number;
}

export interface LearningPlatformRoleAssignmentPage {
  readonly assignments: readonly LearningPlatformRoleAssignmentSummary[];
  readonly endCursor: string | null;
  readonly hasNextPage: boolean;
}

export interface LearningPlatformAuditEventSummary {
  readonly id: string;
  readonly actorUserId: string | null;
  readonly action: string;
  readonly targetKind: string;
  readonly targetId: string;
  readonly reason: string;
  readonly occurredAt: Date;
  readonly expiresAt: Date;
}

export interface LearningPlatformAuditEventPage {
  readonly events: readonly LearningPlatformAuditEventSummary[];
  readonly endCursor: string | null;
  readonly hasNextPage: boolean;
}

export interface LearningPlatformRoleManagementRepositoryPort {
  listAssignments(
    actorUserId: string,
    first: number,
    afterUserId: string | null,
  ): Promise<LearningPlatformRoleAssignmentPage>;
  listAuditEvents(
    actorUserId: string,
    first: number,
    afterCursor: string | null,
  ): Promise<LearningPlatformAuditEventPage>;
  changeRole(command: ManageLearningPlatformRoleCommand): Promise<ManagedLearningPlatformRole>;
  revokeRole(command: RevokeLearningPlatformRoleCommand): Promise<ManagedLearningPlatformRole>;
}
