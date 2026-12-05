import { createHash, randomBytes } from 'node:crypto';
import type { LearningOperationPrincipalKind } from '../../application/ports/learning-operation-ticket.port';

export function createLearningPrincipalKey(
  principalKind: LearningOperationPrincipalKind,
  principalId: string,
): string {
  return createHash('sha256').update(`${principalKind}:${principalId}`).digest('hex');
}

export function createLearningOpeningId(): string {
  return `lop_${randomBytes(18).toString('base64url')}`;
}

export function createLearningPresentationSeed(): string {
  return `v1:${randomBytes(32).toString('base64url')}`;
}
