import { ACCESS_JWT_ISSUER } from './access-jwt.constants';

export const SERVICE_TOKEN = {
  ISSUER: ACCESS_JWT_ISSUER,
  AUDIENCE: 'dash-stack-social',
  ALGORITHM: 'ES256',
  TTL_SECONDS: 5 * 60,
  THROTTLE_LIMIT: 30,
  THROTTLE_TTL_MS: 60_000,
  KEY_SET_CACHE_CONTROL: 'public, max-age=300',
} as const;
