import { requireLearningTestDatabaseUrl } from './learning-test-database';

describe('requireLearningTestDatabaseUrl', () => {
  const originalDatabaseUrl = process.env.LEARNING_TEST_DATABASE_URL;

  afterEach(() => {
    if (originalDatabaseUrl === undefined) {
      delete process.env.LEARNING_TEST_DATABASE_URL;
    } else {
      process.env.LEARNING_TEST_DATABASE_URL = originalDatabaseUrl;
    }
  });

  it('should_reject_a_missing_database_url', () => {
    delete process.env.LEARNING_TEST_DATABASE_URL;

    expect(() => requireLearningTestDatabaseUrl('Learning')).toThrow(
      'LEARNING_TEST_DATABASE_URL is required; no application database fallback',
    );
  });

  it.each([
    'http://localhost/learning_foundation_test',
    'postgresql://localhost/production',
    'postgresql://remote.example/learning_foundation_test',
    'not-a-url',
  ])('should_reject_a_database_url_outside_the_dedicated_loopback_database', (databaseUrl) => {
    process.env.LEARNING_TEST_DATABASE_URL = databaseUrl;

    expect(() => requireLearningTestDatabaseUrl('Learning')).toThrow(
      'Learning tests require the dedicated loopback learning_foundation_test database',
    );
  });

  it('should_return_the_dedicated_loopback_database_url', () => {
    process.env.LEARNING_TEST_DATABASE_URL =
      'postgresql://localhost/learning_foundation_test?schema=public';

    expect(requireLearningTestDatabaseUrl('Learning')).toBe(process.env.LEARNING_TEST_DATABASE_URL);
  });
});
