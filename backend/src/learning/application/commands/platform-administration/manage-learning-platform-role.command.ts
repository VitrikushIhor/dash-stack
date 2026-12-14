import type { LearningPlatformRole } from '../../../domain/platform/learning-platform-role';

type PlatformRoleOperation = {
  readonly actorUserId: string;
  readonly targetUserId: string;
  readonly reason: string;
  readonly idempotencyKey: string;
  readonly requestId: string;
};

export type ManageLearningPlatformRoleCommand = PlatformRoleOperation & {
  readonly role: LearningPlatformRole;
  readonly expectedRevision: number | null;
};

export type RevokeLearningPlatformRoleCommand = PlatformRoleOperation & {
  readonly expectedRevision: number;
};

export type ListLearningPlatformRoleAssignmentsCommand = {
  readonly actorUserId: string;
  readonly first: number;
  readonly afterUserId: string | null;
};

export type ListLearningPlatformAuditEventsCommand = {
  readonly actorUserId: string;
  readonly first: number;
  readonly afterCursor: string | null;
};

type Confirmed<T> = T & { readonly confirmation: string };

export type ManageLearningPlatformRoleInput = Confirmed<ManageLearningPlatformRoleCommand>;
export type RevokeLearningPlatformRoleInput = Confirmed<RevokeLearningPlatformRoleCommand>;
