import { Inject, Injectable } from '@nestjs/common';
import { MS_IN_SECOND } from '../../../domain/constants/auth.constants';
import { SERVICE_TOKEN } from '../../../shared/constants/service-token.constants';
import type { IssueServiceTokenCommand } from '../../commands/issue-service-token.command';
import type { PlatformRoleRepositoryPort } from '../../ports/outgoing/platform-role.repository.port';
import type { ServiceTokenSignerPort } from '../../ports/outgoing/service-token-signer.port';
import type { ServiceTokenReadModel } from '../../read-models/service-token.read-model';

@Injectable()
export class IssueServiceTokenUseCase {
  constructor(
    @Inject('PlatformRoleRepositoryPort')
    private readonly platformRoles: PlatformRoleRepositoryPort,
    @Inject('ServiceTokenSignerPort')
    private readonly signer: ServiceTokenSignerPort,
  ) {}

  async execute({ userId, sessionId }: IssueServiceTokenCommand): Promise<ServiceTokenReadModel> {
    const platformRole = await this.platformRoles.findByUserId(userId);
    const issuedAt = Math.floor(Date.now() / MS_IN_SECOND);
    const expiresAt = issuedAt + SERVICE_TOKEN.TTL_SECONDS;

    const token = this.signer.sign({
      iss: SERVICE_TOKEN.ISSUER,
      aud: SERVICE_TOKEN.AUDIENCE,
      sub: userId,
      sessionId,
      ...(platformRole ? { platformRole } : {}),
      iat: issuedAt,
      exp: expiresAt,
    });

    return { token, expiresAt: new Date(expiresAt * MS_IN_SECOND) };
  }
}
