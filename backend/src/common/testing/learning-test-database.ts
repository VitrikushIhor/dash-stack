export function requireLearningTestDatabaseUrl(suiteName: string): string {
  const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('LEARNING_TEST_DATABASE_URL is required; no application database fallback');
  }

  let target: URL;
  try {
    target = new URL(databaseUrl);
  } catch {
    throw new Error(
      `${suiteName} tests require the dedicated loopback learning_foundation_test database`,
    );
  }
  if (
    !['postgres:', 'postgresql:'].includes(target.protocol) ||
    !['localhost', '127.0.0.1'].includes(target.hostname) ||
    target.pathname !== '/learning_foundation_test'
  ) {
    throw new Error(
      `${suiteName} tests require the dedicated loopback learning_foundation_test database`,
    );
  }

  return databaseUrl;
}
