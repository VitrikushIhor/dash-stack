import { ArgumentsHost, Catch, ExceptionFilter, HttpServer } from '@nestjs/common';
import type { GqlContextType } from '@nestjs/graphql';
import { Prisma } from '@prisma/client';
import { GraphQLError } from 'graphql';
import { PrismaClientExceptionFilter } from 'nestjs-prisma';

@Catch(Prisma.PrismaClientKnownRequestError)
export class GraphqlAwarePrismaClientExceptionFilter implements ExceptionFilter {
  private readonly httpFilter: PrismaClientExceptionFilter;

  constructor(httpAdapter: HttpServer) {
    this.httpFilter = new PrismaClientExceptionFilter(httpAdapter);
  }

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost): void | GraphQLError {
    if (host.getType<GqlContextType>() === 'graphql') {
      return new GraphQLError('Internal server error', {
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      });
    }
    this.httpFilter.catch(exception, host);
  }
}
