const POSTGRES_PROTOCOLS: readonly string[] = ['postgres:', 'postgresql:'];
const LOOPBACK_HOSTS: readonly string[] = ['localhost', '127.0.0.1'];
const LEARNING_TEST_DATABASE_PATH = '/learning_foundation_test';

function parseDatabaseUrl(databaseUrl: string): URL | null {
  try {
    return new URL(databaseUrl);
  } catch {
    return null;
  }
}

function isDedicatedLoopbackDatabase(target: URL): boolean {
  const isPostgres = POSTGRES_PROTOCOLS.includes(target.protocol);
  const isLoopback = LOOPBACK_HOSTS.includes(target.hostname);
  return isPostgres && isLoopback && target.pathname === LEARNING_TEST_DATABASE_PATH;
}

export function requireLearningTestDatabaseUrl(suiteName: string): string {
  const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('LEARNING_TEST_DATABASE_URL is required; no application database fallback');
  }

  const target = parseDatabaseUrl(databaseUrl);
  if (target === null || !isDedicatedLoopbackDatabase(target)) {
    throw new Error(
      `${suiteName} tests require the dedicated loopback learning_foundation_test database`,
    );
  }

  return databaseUrl;
}
