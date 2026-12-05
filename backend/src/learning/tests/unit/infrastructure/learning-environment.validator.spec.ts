import { validateLearningEnvironment } from '../../../infrastructure/security/learning-environment.validator';

describe('Learning environment validation', () => {
  const valid = {
    NODE_ENV: 'production',
    LEARNING_OPERATION_SIGNING_KEYS: JSON.stringify({ v1: Buffer.alloc(32, 1).toString('base64') }),
    LEARNING_OPERATION_ACTIVE_KEY_VERSION: 'v1',
  };
  it('should_accept_valid_production_keys', () =>
    expect(() => validateLearningEnvironment(valid)).not.toThrow());
  it.each([
    { LEARNING_OPERATION_SIGNING_KEYS: undefined },
    { LEARNING_OPERATION_ACTIVE_KEY_VERSION: undefined },
    { LEARNING_OPERATION_SIGNING_KEYS: '{' },
    { LEARNING_OPERATION_ACTIVE_KEY_VERSION: 'unknown' },
  ])('should_reject_invalid_production_keys', (patch) =>
    expect(() => validateLearningEnvironment({ ...valid, ...patch })).toThrow(),
  );
  it('should_allow_absent_development_keys', () =>
    expect(() => validateLearningEnvironment({ NODE_ENV: 'development' })).not.toThrow());
  it('should_reject_malformed_development_keys', () =>
    expect(() =>
      validateLearningEnvironment({
        NODE_ENV: 'development',
        LEARNING_OPERATION_SIGNING_KEYS: '{',
      }),
    ).toThrow());
});
