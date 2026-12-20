import { describe, expect, it } from 'vitest'
import {
  AUDIT_ACTION_LABELS,
  auditActionLabel,
  auditActor,
  auditCaseId,
  auditReason,
  auditTarget,
  formatAuditDate,
  formatAuditWhen,
  toAuditRow,
  type AuditEvent,
} from './audit-event.model'

const NOW = new Date(2026, 11, 19, 11, 9)
const local = (day: number, hour: number, minute: number, month = 11, year = 2026): string =>
  new Date(year, month, day, hour, minute).toISOString()

const EVENT: AuditEvent = {
  id: 'event-1',
  action: 'MODERATION_CASE_RESOLVED',
  actorKey: 'user:a91c4e07-2b3d-4f68-8e15-60c7d2b4f9a1',
  targetKind: 'MODERATION_CASE',
  targetId: 'c7d20f4a-1111-2222-3333-444455556666',
  reason: 'Copyright holder confirmed permission.',
  occurredAt: local(19, 10, 42),
  expiresAt: local(19, 10, 42, 11, 2027),
  caseId: 'c7d20f4a-1111-2222-3333-444455556666',
}

describe('audit event model', () => {
  describe('auditActionLabel', () => {
    it.each([
      ['PLATFORM_ADMIN_BOOTSTRAPPED', 'First administrator set up'],
      ['PLATFORM_ROLE_ASSIGNED', 'Role assigned'],
      ['PLATFORM_ROLE_CHANGED', 'Role changed'],
      ['PLATFORM_ROLE_UNCHANGED', 'Role unchanged'],
      ['PLATFORM_ROLE_REVOKED', 'Role revoked'],
      ['MODERATION_TEST_REVIEWED', 'Test reviewed'],
      ['MODERATION_TOPIC_REVIEWED', 'Topic reviewed'],
      ['MODERATION_LINEAGE_BLOCK_PREVIEWED', 'Lineage block previewed'],
      ['MODERATION_LINEAGE_BLOCKED', 'Lineage blocked'],
      ['MODERATION_CASE_RESOLVED', 'Case resolved'],
      ['MODERATION_TEST_PURGED', 'Test permanently deleted'],
      ['MODERATION_TOPIC_PURGED', 'Topic permanently deleted'],
    ])('should label %s as "%s"', (action, label) => {
      expect(auditActionLabel(action)).toBe(label)
    })

    it('should cover every action of logic map §10.4', () => {
      expect(Object.keys(AUDIT_ACTION_LABELS)).toHaveLength(12)
    })

    it.each(['MODERATION_SOMETHING_NEW', 'toString', '__proto__', ''])(
      'should fall back to the raw code for the unknown action "%s"',
      (action) => {
        expect(auditActionLabel(action)).toBe(action)
      }
    )
  })

  describe('auditActor', () => {
    it('should read a user actor key as its user ID', () => {
      expect(auditActor('user:d4c8a1f0')).toEqual({ kind: 'user', userId: 'd4c8a1f0' })
    })

    it('should name the bootstrap actor "System (bootstrap)"', () => {
      expect(auditActor('system:learning-platform-bootstrap')).toEqual({
        kind: 'system',
        label: 'System (bootstrap)',
      })
    })

    it.each(['system:other', 'user:', 'robot'])('should keep the unknown key "%s" raw', (key) => {
      expect(auditActor(key)).toEqual({ kind: 'other', key })
    })
  })

  describe('auditReason', () => {
    it.each([
      ['PUBLIC_OR_UNLISTED_CONTENT_REVIEW', 'Public content review'],
      ['PUBLIC_OR_UNLISTED_LINEAGE_IMPACT_PREVIEW', 'Public lineage preview'],
    ])('should show the system reason %s as "%s"', (reason, text) => {
      expect(auditReason(reason)).toEqual({ text, isSystem: true })
    })

    it('should keep a written reason', () => {
      expect(auditReason(' Joins the trust and safety team. ')).toEqual({
        text: 'Joins the trust and safety team.',
        isSystem: false,
      })
    })

    it('should show a dash for an empty reason', () => {
      expect(auditReason('  ')).toEqual({ text: '—', isSystem: false })
    })
  })

  describe('auditTarget', () => {
    it.each([
      ['TEST', 'Test ID', ['/tests', 't-1']],
      ['TOPIC', 'Topic ID', ['/topics', 't-1']],
      ['USER', 'User ID', null],
      ['TEST_LINEAGE', 'Lineage ID', null],
      ['MODERATION_CASE', 'Case ID', null],
      ['SOMETHING_NEW', 'Target ID', null],
    ])('should describe a %s target', (kind, idLabel, link) => {
      expect(auditTarget(kind, 't-1')).toEqual({ kind, id: 't-1', idLabel, link })
    })
  })

  describe('auditCaseId', () => {
    it('should take the case ID the backend returns for a MODERATION_CASE row', () => {
      expect(auditCaseId(EVENT)).toBe(EVENT.caseId)
    })

    it('should take the case ID a MODERATION_LINEAGE_BLOCKED row opened', () => {
      expect(auditCaseId({ caseId: 'case-opened-by-block' })).toBe('case-opened-by-block')
    })

    it.each([null, '', '   '])('should have no case ID when the backend returns %j', (caseId) => {
      expect(auditCaseId({ caseId })).toBeNull()
    })
  })

  describe('formatAuditWhen', () => {
    it('should show the time and relative time for today', () => {
      expect(formatAuditWhen(local(19, 11, 5), NOW).text).toBe('11:05 · 4 minutes ago')
    })

    it('should show "Just now" for an event under a minute old', () => {
      expect(formatAuditWhen(local(19, 11, 9), NOW).text).toBe('11:09 · Just now')
    })

    it('should show "Yesterday" with the time for the previous day', () => {
      expect(formatAuditWhen(local(18, 16, 20), NOW).text).toBe('Yesterday 16:20')
    })

    it('should show the date for older events', () => {
      expect(formatAuditWhen(local(3, 9, 0, 10), NOW).text).toBe('3 Nov 2026')
    })

    it('should keep the ISO value and a full local title', () => {
      const iso = local(19, 11, 5)
      const when = formatAuditWhen(iso, NOW)
      expect(when.iso).toBe(iso)
      expect(when.title).toContain('19 Dec 2026')
    })

    it('should show an unreadable value as is', () => {
      expect(formatAuditWhen('not a date', NOW).text).toBe('not a date')
    })
  })

  describe('formatAuditDate', () => {
    it('should show the local date', () => {
      expect(formatAuditDate(local(15, 10, 42, 11, 2027)).text).toBe('15 Dec 2027')
    })
  })

  describe('toAuditRow', () => {
    it('should offer "Resolve case…" only when the role can resolve', () => {
      expect(toAuditRow(EVENT, NOW, true).resolveCaseId).toBe(EVENT.caseId)
      expect(toAuditRow(EVENT, NOW, false).resolveCaseId).toBeNull()
    })

    it('should not crash on an unknown action', () => {
      const row = toAuditRow({ ...EVENT, action: 'FUTURE_ACTION' }, NOW, true)
      expect(row.action).toBe('FUTURE_ACTION')
    })
  })
})
