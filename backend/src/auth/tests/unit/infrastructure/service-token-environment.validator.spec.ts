import { generateKeyPairSync } from 'node:crypto';
import { validateServiceTokenEnvironment } from '../../../infrastructure/security/service-token-environment.validator';
import { createServiceTokenPrivateKey } from '../../fixtures/service-token-keys';

const INVALID_CONFIGURATION = 'Invalid service token signing key configuration';

describe('Service token environment validation', () => {
  const privateKey = createServiceTokenPrivateKey();
  const rsaKey = generateKeyPairSync('rsa', { modulusLength: 2048 })
    .privateKey.export({ format: 'der', type: 'pkcs8' })
    .toString('base64');
  const valid = {
    NODE_ENV: 'production',
    SERVICE_TOKEN_SIGNING_KEYS: JSON.stringify({ k1: privateKey }),
    SERVICE_TOKEN_ACTIVE_KEY_ID: 'k1',
  };

  it.each([
    ['one key', {}],
    [
      'two keys',
      {
        SERVICE_TOKEN_SIGNING_KEYS: JSON.stringify({
          k1: privateKey,
          k2: createServiceTokenPrivateKey(),
        }),
      },
    ],
  ])('should_accept_%s_in_production', (_caseName, override) => {
    expect(() => validateServiceTokenEnvironment({ ...valid, ...override })).not.toThrow();
  });

  it.each([
    ['missing keys', { SERVICE_TOKEN_SIGNING_KEYS: undefined }],
    ['empty keys', { SERVICE_TOKEN_SIGNING_KEYS: '' }],
    ['missing active key ID', { SERVICE_TOKEN_ACTIVE_KEY_ID: undefined }],
    [
      'both variables absent',
      { SERVICE_TOKEN_SIGNING_KEYS: undefined, SERVICE_TOKEN_ACTIVE_KEY_ID: undefined },
    ],
    ['both variables empty', { SERVICE_TOKEN_SIGNING_KEYS: '', SERVICE_TOKEN_ACTIVE_KEY_ID: '' }],
    ['unknown active key ID', { SERVICE_TOKEN_ACTIVE_KEY_ID: 'k2' }],
    ['malformed JSON', { SERVICE_TOKEN_SIGNING_KEYS: `{"k1":"${privateKey}"` }],
    ['no keys in the object', { SERVICE_TOKEN_SIGNING_KEYS: '{}' }],
    [
      'three keys',
      {
        SERVICE_TOKEN_SIGNING_KEYS: JSON.stringify({
          k1: privateKey,
          k2: privateKey,
          k3: privateKey,
        }),
      },
    ],
    ['unsafe key ID', { SERVICE_TOKEN_SIGNING_KEYS: JSON.stringify({ 'k 1': privateKey }) }],
    ['malformed key', { SERVICE_TOKEN_SIGNING_KEYS: JSON.stringify({ k1: 'bm90LWEta2V5' }) }],
    [
      'key on another curve',
      {
        SERVICE_TOKEN_SIGNING_KEYS: JSON.stringify({
          k1: createServiceTokenPrivateKey('secp384r1'),
        }),
      },
    ],
    ['RSA key', { SERVICE_TOKEN_SIGNING_KEYS: JSON.stringify({ k1: rsaKey }) }],
  ])('should_reject_%s_without_printing_the_value', (_caseName, override) => {
    expect(() => validateServiceTokenEnvironment({ ...valid, ...override })).toThrow(
      new Error(INVALID_CONFIGURATION),
    );
  });

  it.each([
    ['absent', {}],
    ['empty', { SERVICE_TOKEN_SIGNING_KEYS: '', SERVICE_TOKEN_ACTIVE_KEY_ID: '' }],
  ])('should_allow_%s_development_configuration', (_caseName, environment) => {
    expect(() =>
      validateServiceTokenEnvironment({ NODE_ENV: 'development', ...environment }),
    ).not.toThrow();
  });

  it('should_reject_malformed_development_configuration', () => {
    expect(() =>
      validateServiceTokenEnvironment({
        NODE_ENV: 'development',
        SERVICE_TOKEN_SIGNING_KEYS: '{',
        SERVICE_TOKEN_ACTIVE_KEY_ID: 'k1',
      }),
    ).toThrow(INVALID_CONFIGURATION);
  });
});
