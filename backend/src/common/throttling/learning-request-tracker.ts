import { isIP } from 'node:net';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getLearningRequestTracker(request: object): string {
  const requestRecord = isRecord(request) ? request : {};
  const user = isRecord(requestRecord.user) ? requestRecord.user : null;
  if (typeof user?.id === 'string' && user.id.length > 0) return `user:${user.id}`;

  // x-real-ip is trusted only when ingress overwrites it before the Next BFF.
  const headers = isRecord(requestRecord.headers) ? requestRecord.headers : {};
  const ingressAddress = headers['x-real-ip'];
  const remoteAddress =
    typeof ingressAddress === 'string' && isIP(ingressAddress) !== 0
      ? ingressAddress
      : typeof requestRecord.ip === 'string'
        ? requestRecord.ip
        : 'unknown';

  return `ip:${remoteAddress}`;
}
