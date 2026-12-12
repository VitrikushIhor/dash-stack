import type { PoolConfig } from 'pg';

export const INVALID_DATABASE_SCHEMA_CONFIGURATION = 'Invalid database schema configuration';

export function databasePoolConfig(connectionString: string | undefined): PoolConfig {
  if (!connectionString) throw new Error('Database URL is required');

  const schema = new URL(connectionString).searchParams.get('schema');
  if (schema && !/^[A-Za-z_]\w*$/.test(schema)) {
    throw new Error(INVALID_DATABASE_SCHEMA_CONFIGURATION);
  }

  return {
    connectionString,
    ...(schema ? { options: `-c search_path=${schema}` } : {}),
  };
}
