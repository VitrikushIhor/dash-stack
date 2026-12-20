import { formatRelativeTime } from '../../../shared/util'

/** Logic map §10.4: `first` is 50 by default and at most 100. */
export const AUDIT_PAGE_SIZE = 50
export const AUDIT_MAX_PAGE_SIZE = 100

/** One `LearningPlatformAuditEvent`. `action` and `targetKind` are open strings in the schema. */
export type AuditEvent = {
  id: string
  action: string
  actorKey: string
  targetKind: string
  targetId: string
  reason: string
  occurredAt: string
  expiresAt: string
  /** Case the event opened or resolved (`MODERATION_LINEAGE_BLOCKED`, `MODERATION_CASE` rows). */
  caseId: string | null
}

/**
 * Router targets of the other domains. Domains never import each other (ARCHITECTURE.md §3), so
 * these paths are duplicated here. Keep in sync with `app.routes.ts` (`/tests/:testId`,
 * `/topics/:topicId`) and with the `caseId` query parameter that `/cases/resolve` pre-fills
 * (moderation-cases `RESOLVE_CASE_ID_PARAM`, lineage-moderation `RESOLVE_CASE_ID_PARAM`).
 */
export const TEST_REVIEW_PATH = '/tests'
export const TOPIC_REVIEW_PATH = '/topics'
export const RESOLVE_CASE_PATH = '/cases/resolve'
export const RESOLVE_CASE_ID_PARAM = 'caseId'

/** The backend's `LEARNING_PLATFORM_AUDIT` values, copied (TD-009). */
export const AUDIT_TARGET_KINDS = {
  USER: 'USER',
  TEST: 'TEST',
  TOPIC: 'TOPIC',
  TEST_LINEAGE: 'TEST_LINEAGE',
  MODERATION_CASE: 'MODERATION_CASE',
} as const

const USER_ACTOR_PREFIX = 'user:'
const BOOTSTRAP_ACTOR = 'system:learning-platform-bootstrap'

/** Action labels (logic map §10.4). An action missing here is shown as its raw code. */
export const AUDIT_ACTION_LABELS: Readonly<Record<string, string>> = {
  PLATFORM_ADMIN_BOOTSTRAPPED: 'First administrator set up',
  PLATFORM_ROLE_ASSIGNED: 'Role assigned',
  PLATFORM_ROLE_CHANGED: 'Role changed',
  PLATFORM_ROLE_UNCHANGED: 'Role unchanged',
  PLATFORM_ROLE_REVOKED: 'Role revoked',
  MODERATION_TEST_REVIEWED: 'Test reviewed',
  MODERATION_TOPIC_REVIEWED: 'Topic reviewed',
  MODERATION_LINEAGE_BLOCK_PREVIEWED: 'Lineage block previewed',
  MODERATION_LINEAGE_BLOCKED: 'Lineage blocked',
  MODERATION_CASE_RESOLVED: 'Case resolved',
  MODERATION_TEST_PURGED: 'Test permanently deleted',
  MODERATION_TOPIC_PURGED: 'Topic permanently deleted',
}

/** System reasons written for public or unlisted content, shown grey (logic map §10.4). */
const SYSTEM_REASON_LABELS: Readonly<Record<string, string>> = {
  PUBLIC_OR_UNLISTED_CONTENT_REVIEW: 'Public content review',
  PUBLIC_OR_UNLISTED_LINEAGE_IMPACT_PREVIEW: 'Public lineage preview',
}

/** What the copy button names the target ID ("Copy test ID", toast "Test ID copied."). */
const TARGET_ID_LABELS: Readonly<Record<string, string>> = {
  USER: 'User ID',
  TEST: 'Test ID',
  TOPIC: 'Topic ID',
  TEST_LINEAGE: 'Lineage ID',
  MODERATION_CASE: 'Case ID',
}
const FALLBACK_TARGET_ID_LABEL = 'Target ID'
const NO_REASON = '—'

export type AuditActor =
  | { kind: 'user'; userId: string }
  | { kind: 'system'; label: string }
  | { kind: 'other'; key: string }

export type AuditReason = { text: string; isSystem: boolean }

export type AuditTarget = {
  kind: string
  id: string
  idLabel: string
  /** Router link of the review page for `TEST` / `TOPIC`, otherwise `null`. */
  link: readonly string[] | null
}

export type AuditWhen = { iso: string; text: string; title: string }

export type AuditDate = { iso: string; text: string }

export type AuditRow = {
  id: string
  when: AuditWhen
  action: string
  actor: AuditActor
  target: AuditTarget
  reason: AuditReason
  keptUntil: AuditDate
  /** Case ID for "Resolve case…", or `null` when the row has none or the role cannot resolve. */
  resolveCaseId: string | null
}

const own = (map: Readonly<Record<string, string>>, key: string): string | undefined =>
  Object.hasOwn(map, key) ? map[key] : undefined

/** Label of an audit action; an unknown action falls back to its raw code. */
export function auditActionLabel(action: string): string {
  return own(AUDIT_ACTION_LABELS, action) ?? action
}

export function auditActor(actorKey: string): AuditActor {
  if (actorKey === BOOTSTRAP_ACTOR) return { kind: 'system', label: 'System (bootstrap)' }
  if (actorKey.startsWith(USER_ACTOR_PREFIX) && actorKey.length > USER_ACTOR_PREFIX.length) {
    return { kind: 'user', userId: actorKey.slice(USER_ACTOR_PREFIX.length) }
  }
  return { kind: 'other', key: actorKey }
}

export function auditReason(reason: string): AuditReason {
  const system = own(SYSTEM_REASON_LABELS, reason)
  if (system !== undefined) return { text: system, isSystem: true }
  const text = reason.trim()
  return text === '' ? { text: NO_REASON, isSystem: false } : { text, isSystem: false }
}

export function auditTarget(targetKind: string, targetId: string): AuditTarget {
  const link =
    targetKind === AUDIT_TARGET_KINDS.TEST
      ? [TEST_REVIEW_PATH, targetId]
      : targetKind === AUDIT_TARGET_KINDS.TOPIC
        ? [TOPIC_REVIEW_PATH, targetId]
        : null
  return {
    kind: targetKind,
    id: targetId,
    idLabel: own(TARGET_ID_LABELS, targetKind) ?? FALLBACK_TARGET_ID_LABEL,
    link,
  }
}

/**
 * The case a row can resolve: the `caseId` the backend derives for the event (the target of a
 * `MODERATION_CASE` row, the case a `MODERATION_LINEAGE_BLOCKED` row opened). Blank means none.
 */
export function auditCaseId(event: Pick<AuditEvent, 'caseId'>): string | null {
  const caseId = event.caseId?.trim() ?? ''
  return caseId === '' ? null : caseId
}

const TIME_FORMAT = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const FULL_FORMAT = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'medium' })

function parseDate(value: string): Date | null {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/**
 * "When" in local time (m19): today "11:05 · 4 minutes ago", yesterday "Yesterday 16:20", older
 * "3 Nov 2026". The full local date and time is the title; an unreadable value is shown as is.
 */
export function formatAuditWhen(occurredAt: string, now: Date): AuditWhen {
  const date = parseDate(occurredAt)
  if (date === null) return { iso: occurredAt, text: occurredAt, title: occurredAt }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  const time = TIME_FORMAT.format(date)
  const text = sameLocalDay(date, now)
    ? `${time} · ${formatRelativeTime(date, now)}`
    : sameLocalDay(date, yesterday)
      ? `Yesterday ${time}`
      : DATE_FORMAT.format(date)
  return { iso: occurredAt, text, title: FULL_FORMAT.format(date) }
}

/** "Kept until" (`expiresAt`) as a local date, "15 Dec 2027". */
export function formatAuditDate(value: string): AuditDate {
  const date = parseDate(value)
  return { iso: value, text: date === null ? value : DATE_FORMAT.format(date) }
}

export function toAuditRow(event: AuditEvent, now: Date, canResolve: boolean): AuditRow {
  return {
    id: event.id,
    when: formatAuditWhen(event.occurredAt, now),
    action: auditActionLabel(event.action),
    actor: auditActor(event.actorKey),
    target: auditTarget(event.targetKind, event.targetId),
    reason: auditReason(event.reason),
    keptUntil: formatAuditDate(event.expiresAt),
    resolveCaseId: canResolve ? auditCaseId(event) : null,
  }
}
