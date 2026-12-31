import { Inject, Injectable } from '@nestjs/common';
import type { ServiceTokenSignerPort } from '../../ports/outgoing/service-token-signer.port';
import type { ServiceTokenPublicKeyReadModel } from '../../read-models/service-token.read-model';

@Injectable()
export class GetServiceTokenKeysUseCase {
  constructor(
    @Inject('ServiceTokenSignerPort')
    private readonly signer: ServiceTokenSignerPort,
  ) {}

  execute(): readonly ServiceTokenPublicKeyReadModel[] {
    return this.signer.getPublicKeys();
  }
}
