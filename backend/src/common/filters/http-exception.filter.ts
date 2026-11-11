import type { GqlContextType } from '@nestjs/graphql';
import { GraphQLError } from 'graphql';
import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: HttpException, host: ArgumentsHost) {
    if (host.getType<GqlContextType>() === 'graphql') {
      const status = exception.getStatus();
      const codes: Readonly<Record<number, string>> = {
        400: 'BAD_REQUEST',
        401: 'UNAUTHORIZED',
        403: 'FORBIDDEN',
        404: 'NOT_FOUND',
        409: 'CONFLICT',
        429: 'TOO_MANY_REQUESTS',
      };
      this.logger.error(`HTTP request rejected with status ${status}`);
      return new GraphQLError(status >= 500 ? 'Internal server error' : exception.message, {
        extensions: { code: codes[status] ?? 'INTERNAL_SERVER_ERROR' },
      });
    }
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status = exception.getStatus ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const errorResponse = exception.getResponse();
    const message =
      typeof errorResponse === 'object' && 'message' in errorResponse
        ? errorResponse['message']
        : errorResponse;

    this.logger.error(`HTTP request rejected with status ${status}`);

    response.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.path,
      message,
    });
  }
}
