export class ServiceTokenResponseDto {
  token: string;
  expiresAt: string;
}

export class JsonWebKeyDto {
  kid: string;
  kty: string;
  crv: string;
  x: string;
  y: string;
  alg: string;
  use: string;
}

export class JsonWebKeySetResponseDto {
  keys: JsonWebKeyDto[];
}
