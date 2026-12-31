import { createPublicKey, type JsonWebKey } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ServiceUnavailableException } from '../../../../common/exceptions/domain.exception';
import type { ServiceTokenClaims } from '../../../application/ports/outgoing/service-token-signer.port';
import type { ServiceTokenPublicKeyReadModel } from '../../../application/read-models/service-token.read-model';
import { Es256ServiceTokenSignerAdapter } from '../../../infrastructure/security/es256-service-token-signer.adapter';
import { createServiceTokenPrivateKey } from '../../fixtures/service-token-keys';

describe('Es256ServiceTokenSignerAdapter', () => {
  const serializedKeys = {
    old: createServiceTokenPrivateKey(),
    next: createServiceTokenPrivateKey(),
  };
  const issuedAt = Math.floor(Date.now() / 1000);
  const claims: ServiceTokenClaims = {
    iss: 'dash-stack-auth',
    aud: 'dash-stack-social',
    sub: 'user-1',
    sessionId: 'session-1',
    iat: issuedAt,
    exp: issuedAt + 300,
  };

  const createSigner = (keys: Record<string, string>, activeKeyId: string) =>
    new Es256ServiceTokenSignerAdapter(
      new ConfigService({ serviceToken: { signingKeys: JSON.stringify(keys), activeKeyId } }),
    );
  const verify = (token: string, key: ServiceTokenPublicKeyReadModel): ServiceTokenClaims => {
    const jwk: JsonWebKey = { ...key };
    return new JwtService().verify<ServiceTokenClaims>(token, {
      algorithms: ['ES256'],
      publicKey: createPublicKey({ key: jwk, format: 'jwk' }).export({
        format: 'pem',
        type: 'spki',
      }),
    });
  };

  it('should_sign_with_the_active_key_and_publish_its_public_part', () => {
    const signer = createSigner(serializedKeys, 'next');

    const token = signer.sign(claims);

    const header: unknown = JSON.parse(
      Buffer.from(token.split('.')[0], 'base64url').toString('utf8'),
    );
    expect(header).toEqual({ alg: 'ES256', typ: 'JWT', kid: 'next' });
    const [oldKey, nextKey] = signer.getPublicKeys();
    expect(verify(token, nextKey)).toEqual(claims);
    expect(() => verify(token, oldKey)).toThrow('invalid signature');
  });

  it('should_publish_two_keys_without_private_parts', () => {
    const publicKeys = createSigner(serializedKeys, 'old').getPublicKeys();

    expect(publicKeys.map(({ kid }) => kid)).toEqual(['old', 'next']);
    for (const key of publicKeys) {
      expect(Object.keys(key).sort()).toEqual(['alg', 'crv', 'kid', 'kty', 'use', 'x', 'y']);
    }
  });

  it('should_keep_a_token_valid_after_the_active_key_changes', () => {
    const token = createSigner(serializedKeys, 'old').sign(claims);

    const [oldKey] = createSigner(serializedKeys, 'next').getPublicKeys();

    expect(verify(token, oldKey)).toEqual(claims);
  });

  it('should_be_unavailable_when_keys_are_not_configured', () => {
    const signer = new Es256ServiceTokenSignerAdapter(new ConfigService({}));

    expect(() => signer.sign(claims)).toThrow(ServiceUnavailableException);
    expect(() => signer.getPublicKeys()).toThrow(ServiceUnavailableException);
  });
});
