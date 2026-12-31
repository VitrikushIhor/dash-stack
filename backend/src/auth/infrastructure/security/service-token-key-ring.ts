import { createPrivateKey, type KeyObject } from 'node:crypto';
import { z } from 'zod';

const KEY_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const MAX_KEYS = 2;
const P256_CURVE = 'prime256v1';
const INVALID_CONFIGURATION = 'Invalid service token signing key configuration';

const serializedKeysSchema = z
  .record(z.string().regex(KEY_ID_PATTERN), z.string().min(1))
  .refine((keys) => {
    const { length } = Object.keys(keys);
    return length > 0 && length <= MAX_KEYS;
  });

export interface ServiceTokenKeyRing {
  readonly keys: ReadonlyMap<string, KeyObject>;
  readonly activeKeyId: string;
  readonly activeKey: KeyObject;
}

function isConfigured(value: unknown): boolean {
  return value !== undefined && value !== '';
}

function parsePrivateKey(encoded: string): KeyObject {
  const key = createPrivateKey({
    key: Buffer.from(encoded, 'base64'),
    format: 'der',
    type: 'pkcs8',
  });
  if (key.asymmetricKeyDetails?.namedCurve !== P256_CURVE) throw new Error(INVALID_CONFIGURATION);
  return key;
}

export function hasServiceTokenKeyConfiguration(
  serializedKeys: unknown,
  activeKeyId: unknown,
): boolean {
  return isConfigured(serializedKeys) || isConfigured(activeKeyId);
}

/** Every failure throws the same message, so key material cannot reach the logs. */
export function parseServiceTokenKeyRing(
  serializedKeys: unknown,
  activeKeyId: unknown,
): ServiceTokenKeyRing {
  try {
    const serialized = serializedKeysSchema.parse(JSON.parse(z.string().parse(serializedKeys)));
    const keyId = z.string().parse(activeKeyId);
    const keys = new Map(
      Object.entries(serialized).map(([id, encoded]) => [id, parsePrivateKey(encoded)]),
    );
    const activeKey = keys.get(keyId);
    if (!activeKey) throw new Error(INVALID_CONFIGURATION);

    return { keys, activeKeyId: keyId, activeKey };
  } catch {
    throw new Error(INVALID_CONFIGURATION);
  }
}
