import {
  buildLearningPlatformBootstrapPoolConfig,
  getLearningPlatformBootstrapFailureMessage,
} from '../../../../maintenance/learning-platform-bootstrap-runtime';
import { ConflictException } from '../../../../../common/exceptions/domain.exception';

describe('Learning platform bootstrap runtime configuration', () => {
  it('should_preserve_the_configured_schema_and_bound_connection_wait', () => {
    expect(
      buildLearningPlatformBootstrapPoolConfig(
        'postgresql://app:secret@localhost/learning?schema=tenant_1',
      ),
    ).toEqual({
      connectionString: 'postgresql://app:secret@localhost/learning?schema=tenant_1',
      options: '-c search_path=tenant_1',
      connectionTimeoutMillis: 10_000,
    });
  });

  it('should_hide_connection_details_from_unexpected_database_errors', () => {
    const message = getLearningPlatformBootstrapFailureMessage(
      new Error('connection failed: postgresql://admin:secret@db.internal/learning'),
    );

    expect(message).toBe(
      'Learning platform administrator bootstrap failed due to a database or internal error',
    );
    expect(message).not.toContain('secret');
    expect(message).not.toContain('db.internal');
  });

  it('should_preserve_safe_domain_conflict_messages', () => {
    expect(
      getLearningPlatformBootstrapFailureMessage(
        new ConflictException('The first platform administrator bootstrap is complete'),
      ),
    ).toBe('The first platform administrator bootstrap is complete');
  });
});
