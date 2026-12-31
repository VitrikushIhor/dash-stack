export interface ServiceTokenReadModel {
  readonly token: string;
  readonly expiresAt: Date;
}

export interface ServiceTokenPublicKeyReadModel {
  readonly kid: string;
  readonly kty: 'EC';
  readonly crv: 'P-256';
  readonly x: string;
  readonly y: string;
  readonly alg: 'ES256';
  readonly use: 'sig';
}
