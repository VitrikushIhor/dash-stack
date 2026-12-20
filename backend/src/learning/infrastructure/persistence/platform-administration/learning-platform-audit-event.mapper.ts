import type { Prisma } from '@prisma/client';
import type { LearningPlatformAuditEventSummary } from '../../../application/dto/platform-administration/learning-platform-role';
import { LEARNING_PLATFORM_AUDIT } from '../../../domain/platform/learning-platform-audit';

export const LEARNING_PLATFORM_AUDIT_EVENT_SELECT = {
  id: true,
  actorKey: true,
  action: true,
  targetKind: true,
  targetId: true,
  reason: true,
  occurredAt: true,
  expiresAt: true,
  details: true,
} as const satisfies Prisma.PlatformAuditEventSelect;

type LearningPlatformAuditEventRow = Prisma.PlatformAuditEventGetPayload<{
  select: typeof LEARNING_PLATFORM_AUDIT_EVENT_SELECT;
}>;

function recordedCaseId(details: Prisma.JsonValue): string | null {
  if (details === null || typeof details !== 'object' || Array.isArray(details)) return null;
  const { caseId } = details;
  return typeof caseId === 'string' && caseId.length > 0 ? caseId : null;
}

// Resolution targets the case itself; a lineage block records the case it opened in its details.
function moderationCaseIdOf(row: LearningPlatformAuditEventRow): string | null {
  if (row.targetKind === LEARNING_PLATFORM_AUDIT.TARGET_KIND.MODERATION_CASE) return row.targetId;
  if (row.action === LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_LINEAGE_BLOCKED) {
    return recordedCaseId(row.details);
  }
  return null;
}

export function toLearningPlatformAuditEventSummary(
  row: LearningPlatformAuditEventRow,
): LearningPlatformAuditEventSummary {
  return {
    id: row.id,
    actorKey: row.actorKey,
    action: row.action,
    targetKind: row.targetKind,
    targetId: row.targetId,
    reason: row.reason,
    occurredAt: row.occurredAt,
    expiresAt: row.expiresAt,
    caseId: moderationCaseIdOf(row),
  };
}
