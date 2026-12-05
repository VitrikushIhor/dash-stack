import { z } from 'zod';

const KEY_VERSION_PATTERN = /^[A-Za-z0-9._-]{1,32}$/;
const keyRingSchema = z
  .record(z.string().regex(KEY_VERSION_PATTERN), z.string())
  .refine((keys) => Object.keys(keys).length > 0 && Object.keys(keys).length <= 8);

export type LearningOperationKeyRing = {
  readonly keys: ReadonlyMap<string, Buffer>;
  readonly activeVersion: string;
};

export function parseLearningOperationKeyRing(
  serializedKeys: unknown,
  activeVersion: unknown,
): LearningOperationKeyRing {
  if (typeof serializedKeys !== 'string' || typeof activeVersion !== 'string') {
    throw new Error('Invalid Learning operation signing key configuration');
  }

  let parsedKeys: unknown;
  try {
    parsedKeys = JSON.parse(serializedKeys);
  } catch {
    throw new Error('Invalid Learning operation signing key configuration');
  }

  const result = keyRingSchema.safeParse(parsedKeys);
  if (
    !result.success ||
    !KEY_VERSION_PATTERN.test(activeVersion) ||
    !Object.prototype.hasOwnProperty.call(result.data, activeVersion)
  ) {
    throw new Error('Invalid Learning operation signing key configuration');
  }

  const keys = new Map<string, Buffer>();
  for (const [version, encoded] of Object.entries(result.data)) {
    const key = Buffer.from(encoded, 'base64');
    if (key.byteLength < 32 || key.toString('base64') !== encoded) {
      throw new Error('Invalid Learning operation signing key configuration');
    }
    keys.set(version, key);
  }

  return { keys, activeVersion };
}
