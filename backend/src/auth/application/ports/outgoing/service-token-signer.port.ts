import type { LearningPlatformRole } from '../../../../learning/domain/platform/learning-platform-role';
import type { ServiceTokenPublicKeyReadModel } from '../../read-models/service-token.read-model';

export interface ServiceTokenClaims {
  readonly iss: string;
  readonly aud: string;
  readonly sub: string;
  readonly sessionId: string;
  readonly platformRole?: LearningPlatformRole;
  readonly iat: number;
  readonly exp: number;
}

export interface ServiceTokenSignerPort {
  sign(claims: ServiceTokenClaims): string;
  getPublicKeys(): readonly ServiceTokenPublicKeyReadModel[];
}
