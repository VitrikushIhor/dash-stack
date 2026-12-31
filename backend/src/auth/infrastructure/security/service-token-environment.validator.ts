import {
  hasServiceTokenKeyConfiguration,
  parseServiceTokenKeyRing,
} from './service-token-key-ring';

export function validateServiceTokenEnvironment(environment: Record<string, unknown>): void {
  const keys = environment.SERVICE_TOKEN_SIGNING_KEYS;
  const activeKeyId = environment.SERVICE_TOKEN_ACTIVE_KEY_ID;
  const isRequired = environment.NODE_ENV === 'production';
  if (!isRequired && !hasServiceTokenKeyConfiguration(keys, activeKeyId)) return;

  parseServiceTokenKeyRing(keys, activeKeyId);
}
