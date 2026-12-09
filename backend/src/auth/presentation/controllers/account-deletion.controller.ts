import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Header,
  HttpStatus,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthUser, UserEntity } from '../../../common/decorators/user.decorator';
import { DeleteAccountUseCase } from '../../application/use-cases/commands/delete-account.use-case';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { AuthCookieHelper } from '../helpers/auth-cookie.helper';
import { DeleteAccountDto } from '../dto/delete-account.dto';

@Controller('me/account')
@UseGuards(JwtAuthGuard, ThrottlerGuard)
export class AccountDeletionController {
  constructor(private readonly deleteAccount: DeleteAccountUseCase) {}

  @Delete()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header('Cache-Control', 'no-store')
  async delete(
    @UserEntity() user: AuthUser,
    @Body() body: DeleteAccountDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.deleteAccount.execute({
      userId: user.id,
      confirmation: body.confirmation,
    });
    AuthCookieHelper.clearAuthCookies(response);
  }
}
