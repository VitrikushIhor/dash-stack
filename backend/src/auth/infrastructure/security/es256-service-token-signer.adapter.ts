import { createPublicKey, type KeyObject } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { ServiceTokenConfig } from '../../../common/configs/config.interface';
import {
  InternalErrorException,
  ServiceUnavailableException,
} from '../../../common/exceptions/domain.exception';
import type {
  ServiceTokenClaims,
  ServiceTokenSignerPort,
} from '../../application/ports/outgoing/service-token-signer.port';
import type { ServiceTokenPublicKeyReadModel } from '../../application/read-models/service-token.read-model';
import { AUTH_ERRORS } from '../../domain/constants/auth-errors';
import { SERVICE_TOKEN } from '../../shared/constants/service-token.constants';
import {
  hasServiceTokenKeyConfiguration,
  parseServiceTokenKeyRing,
  type ServiceTokenKeyRing,
} from './service-token-key-ring';

function toPublicKey(kid: string, privateKey: KeyObject): ServiceTokenPublicKeyReadModel {
  const { x, y } = createPublicKey(privateKey).export({ format: 'jwk' });
  if (!x || !y) throw new InternalErrorException(AUTH_ERRORS.SERVICE_TOKEN_NOT_CONFIGURED);
  return { kid, kty: 'EC', crv: 'P-256', x, y, alg: SERVICE_TOKEN.ALGORITHM, use: 'sig' };
}

@Injectable()
export class Es256ServiceTokenSignerAdapter implements ServiceTokenSignerPort {
  // Not the injected JwtService: that one always signs with the shared access JWT secret.
  private readonly jwt = new JwtService();
  private readonly keyRing: ServiceTokenKeyRing | null;
  private readonly publicKeys: readonly ServiceTokenPublicKeyReadModel[];

  constructor(configService: ConfigService) {
    const config = configService.get<ServiceTokenConfig>('serviceToken');
    this.keyRing = hasServiceTokenKeyConfiguration(config?.signingKeys, config?.activeKeyId)
      ? parseServiceTokenKeyRing(config?.signingKeys, config?.activeKeyId)
      : null;
    this.publicKeys = [...(this.keyRing?.keys ?? [])].map(([kid, key]) => toPublicKey(kid, key));
  }

  sign(claims: ServiceTokenClaims): string {
    const { activeKey, activeKeyId } = this.requireKeyRing();
    return this.jwt.sign(
      { ...claims },
      { algorithm: SERVICE_TOKEN.ALGORITHM, keyid: activeKeyId, privateKey: activeKey },
    );
  }

  getPublicKeys(): readonly ServiceTokenPublicKeyReadModel[] {
    this.requireKeyRing();
    return this.publicKeys;
  }

  private requireKeyRing(): ServiceTokenKeyRing {
    if (!this.keyRing) {
      throw new ServiceUnavailableException(AUTH_ERRORS.SERVICE_TOKEN_NOT_CONFIGURED);
    }
    return this.keyRing;
  }
}
