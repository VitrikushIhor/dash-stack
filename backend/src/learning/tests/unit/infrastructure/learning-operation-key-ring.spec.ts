import { parseLearningOperationKeyRing } from '../../../infrastructure/security/learning-operation-key-ring';

describe('parseLearningOperationKeyRing', () => {
  const activeKey = Buffer.from('0123456789abcdef0123456789abcdef');
  const previousKey = Buffer.from('abcdef0123456789abcdef0123456789');

  it('should_parse_the_active_and_retained_versioned_keys', () => {
    const result = parseLearningOperationKeyRing(
      JSON.stringify({ v1: previousKey.toString('base64'), v2: activeKey.toString('base64') }),
      'v2',
    );

    expect(result.activeVersion).toBe('v2');
    expect(result.keys.get('v1')).toEqual(previousKey);
    expect(result.keys.get('v2')).toEqual(activeKey);
  });

  it.each([
    { reason: 'invalid_json', serialized: '{', activeVersion: 'v1' },
    {
      reason: 'missing_active_key',
      serialized: JSON.stringify({ v1: activeKey.toString('base64') }),
      activeVersion: 'v2',
    },
    {
      reason: 'short_key',
      serialized: JSON.stringify({ v1: Buffer.from('short').toString('base64') }),
      activeVersion: 'v1',
    },
    {
      reason: 'invalid_base64',
      serialized: JSON.stringify({ v1: 'not-base64!' }),
      activeVersion: 'v1',
    },
    {
      reason: 'invalid_key_version',
      serialized: JSON.stringify({ 'bad version': activeKey.toString('base64') }),
      activeVersion: 'bad version',
    },
  ])('should_reject_$reason', ({ serialized, activeVersion }) => {
    expect(() => parseLearningOperationKeyRing(serialized, activeVersion)).toThrow(
      'Invalid Learning operation signing key configuration',
    );
  });
});
