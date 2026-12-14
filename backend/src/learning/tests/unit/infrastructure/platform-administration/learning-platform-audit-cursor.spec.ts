import {
  decodeLearningPlatformAuditCursor,
  encodeLearningPlatformAuditCursor,
} from '../../../../infrastructure/persistence/platform-administration/learning-platform-audit-cursor';

describe('learning platform audit cursor', () => {
  const cursor = { id: 'event-7', occurredAt: new Date('2026-12-01T10:00:00.000Z') };

  it('should_round_trip_an_event_position', () => {
    expect(decodeLearningPlatformAuditCursor(encodeLearningPlatformAuditCursor(cursor))).toEqual(
      cursor,
    );
  });

  it.each([
    ['a non base64url value', 'not a cursor!'],
    ['a padded encoding', `${encodeLearningPlatformAuditCursor(cursor)}=`],
    ['a non json payload', Buffer.from('event-7').toString('base64url')],
    [
      'a payload with extra fields',
      Buffer.from(
        JSON.stringify({ id: 'event-7', occurredAt: '2026-12-01T10:00:00.000Z', role: 'x' }),
      ).toString('base64url'),
    ],
  ])('should_reject_%s', (_label, value) => {
    expect(() => decodeLearningPlatformAuditCursor(value)).toThrow(
      'Invalid platform audit event cursor',
    );
  });
});
