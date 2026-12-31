import {
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthUser, UserEntity } from '../../../common/decorators/user.decorator';
import { getAuthenticatedUserTracker } from '../../../common/throttling/authenticated-user-tracker';
import { IssueServiceTokenUseCase } from '../../application/use-cases/commands/issue-service-token.use-case';
import { GetServiceTokenKeysUseCase } from '../../application/use-cases/queries/get-service-token-keys.use-case';
import { SERVICE_TOKEN } from '../../shared/constants/service-token.constants';
import { JsonWebKeySetResponseDto, ServiceTokenResponseDto } from '../dto/service-token.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

@Controller('auth')
export class ServiceTokenController {
  constructor(
    private readonly issueServiceToken: IssueServiceTokenUseCase,
    private readonly getServiceTokenKeys: GetServiceTokenKeysUseCase,
  ) {}

  @Post('service-token')
  @UseGuards(JwtAuthGuard, ThrottlerGuard)
  @Throttle({
    default: {
      limit: SERVICE_TOKEN.THROTTLE_LIMIT,
      ttl: SERVICE_TOKEN.THROTTLE_TTL_MS,
      getTracker: getAuthenticatedUserTracker,
    },
  })
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async issue(
    @UserEntity() user: AuthUser & { sessionId: string },
  ): Promise<ServiceTokenResponseDto> {
    const { token, expiresAt } = await this.issueServiceToken.execute({
      userId: user.id,
      sessionId: user.sessionId,
    });
    return { token, expiresAt: expiresAt.toISOString() };
  }

  // No throttling: the answer comes from memory, and a shared limit would let anyone block
  // social-chat from reading the keys.
  @Get('.well-known/jwks.json')
  keys(@Res({ passthrough: true }) response: Response): JsonWebKeySetResponseDto {
    const keys = this.getServiceTokenKeys.execute().map((key) => ({ ...key }));
    // Set after the keys are read, so an error response is never cached.
    response.setHeader('Cache-Control', SERVICE_TOKEN.KEY_SET_CACHE_CONTROL);
    return { keys };
  }
}
