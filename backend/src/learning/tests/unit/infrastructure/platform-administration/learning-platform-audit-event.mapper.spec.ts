import type { Prisma } from '@prisma/client';
import { toLearningPlatformAuditEventSummary } from '../../../../infrastructure/persistence/platform-administration/learning-platform-audit-event.mapper';

type AuditEventRow = Parameters<typeof toLearningPlatformAuditEventSummary>[0];

describe('toLearningPlatformAuditEventSummary', () => {
  const occurredAt = new Date('2026-12-09T10:00:00.000Z');
  const expiresAt = new Date('2027-12-09T10:00:00.000Z');

  function row(overrides: Partial<AuditEventRow>): AuditEventRow {
    return {
      id: 'event-1',
      actorKey: 'user:moderator-1',
      action: 'MODERATION_LINEAGE_BLOCKED',
      targetKind: 'TEST_LINEAGE',
      targetId: 'lineage-root',
      reason: 'Policy violation confirmed',
      occurredAt,
      expiresAt,
      details: {},
      ...overrides,
    };
  }

  it('should_map_every_summary_field_without_leaking_the_stored_details', () => {
    expect(
      toLearningPlatformAuditEventSummary(row({ details: { caseId: 'case-1', secret: 'x' } })),
    ).toEqual({
      id: 'event-1',
      actorKey: 'user:moderator-1',
      action: 'MODERATION_LINEAGE_BLOCKED',
      targetKind: 'TEST_LINEAGE',
      targetId: 'lineage-root',
      reason: 'Policy violation confirmed',
      occurredAt,
      expiresAt,
      caseId: 'case-1',
    });
  });

  it('should_use_the_target_id_of_an_event_that_targets_a_moderation_case', () => {
    const summary = toLearningPlatformAuditEventSummary(
      row({
        action: 'MODERATION_CASE_RESOLVED',
        targetKind: 'MODERATION_CASE',
        targetId: 'case-7',
        details: {},
      }),
    );

    expect(summary.caseId).toBe('case-7');
  });

  describe('lineage block details that record no usable case', () => {
    it.each<[string, Prisma.JsonValue]>([
      ['no case id', { rootLineageId: 'lineage-root' }],
      ['an empty case id', { caseId: '' }],
      ['a non string case id', { caseId: 7 }],
      ['an array payload', ['case-1']],
      ['a null payload', null],
      ['a string payload', 'case-1'],
    ])('should_return_no_case_for_%s', (_label, details) => {
      expect(toLearningPlatformAuditEventSummary(row({ details })).caseId).toBeNull();
    });
  });

  it.each([
    ['MODERATION_TEST_REVIEWED', 'TEST'],
    ['MODERATION_LINEAGE_BLOCK_PREVIEWED', 'TEST_LINEAGE'],
    ['PLATFORM_ROLE_ASSIGNED', 'USER'],
  ])('should_ignore_a_case_id_recorded_by_an_unrelated_%s_event', (action, targetKind) => {
    const summary = toLearningPlatformAuditEventSummary(
      row({ action, targetKind, details: { caseId: 'case-1' } }),
    );

    expect(summary.caseId).toBeNull();
  });
});
