import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { AUTH_COOKIE_NAMES } from '../../domain/constants/auth.constants';
import { GqlJwtAuthGuard } from './gql-jwt-auth.guard';

@Injectable()
export class GqlOptionalJwtAuthGuard extends GqlJwtAuthGuard {
  canActivate(context: ExecutionContext): ReturnType<CanActivate['canActivate']> {
    const request = this.getRequest(context);
    if (!this.hasAccessCredentials(request)) return true;
    return super.canActivate(context);
  }

  private hasAccessCredentials(request: Request): boolean {
    const authorization = request.headers.authorization;
    if (authorization !== undefined) return true;

    const parsedCookie = request.cookies?.[AUTH_COOKIE_NAMES.ACCESS_TOKEN];
    if (parsedCookie !== undefined) return true;

    return (
      request.headers.cookie
        ?.split(';')
        .some((cookie) => cookie.trimStart().startsWith(`${AUTH_COOKIE_NAMES.ACCESS_TOKEN}=`)) ??
      false
    );
  }
}
