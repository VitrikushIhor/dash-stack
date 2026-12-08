import type { PoolConfig } from 'pg';
import { ZodError } from 'zod';
import { databasePoolConfig } from '../../common/configs/database-pool-config';
import { DomainException } from '../../common/exceptions/domain.exception';

const DATABASE_CONNECTION_TIMEOUT_MILLISECONDS = 10_000;

export function buildLearningPlatformBootstrapPoolConfig(databaseUrl: string): PoolConfig {
  return {
    ...databasePoolConfig(databaseUrl),
    connectionTimeoutMillis: DATABASE_CONNECTION_TIMEOUT_MILLISECONDS,
  };
}

export function getLearningPlatformBootstrapFailureMessage(error: unknown): string {
  if (error instanceof DomainException) return error.message;
  if (error instanceof ZodError) {
    return error.issues
      .map((issue) => `${issue.path.join('.') || 'configuration'}: ${issue.message}`)
      .join('; ');
  }
  if (error instanceof Error && error.message === 'Invalid database schema configuration') {
    return error.message;
  }
  return 'Learning platform administrator bootstrap failed due to a database or internal error';
}
