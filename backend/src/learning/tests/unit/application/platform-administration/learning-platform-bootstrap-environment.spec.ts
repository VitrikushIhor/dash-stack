import { parseLearningPlatformBootstrapEnvironment } from '../../../../maintenance/learning-platform-bootstrap-environment';

describe('parseLearningPlatformBootstrapEnvironment', () => {
  const validEnvironment = {
    DATABASE_URL: 'postgresql://localhost:5432/learning',
    LEARNING_FIRST_PLATFORM_ADMIN_USER_ID: 'existing-account-id',
    LEARNING_FIRST_PLATFORM_ADMIN_REASON: 'Approved initial moderation access',
    LEARNING_FIRST_PLATFORM_ADMIN_CONFIRMATION: 'BOOTSTRAP_FIRST_PLATFORM_ADMIN',
  };

  it('should_parse_explicit_database_account_reason_and_confirmation', () => {
    expect(parseLearningPlatformBootstrapEnvironment(validEnvironment)).toEqual(validEnvironment);
  });

  it('should_reject_missing_confirmation', () => {
    expect(() =>
      parseLearningPlatformBootstrapEnvironment({
        ...validEnvironment,
        LEARNING_FIRST_PLATFORM_ADMIN_CONFIRMATION: undefined,
      }),
    ).toThrow();
  });

  it('should_reject_a_blank_reason', () => {
    expect(() =>
      parseLearningPlatformBootstrapEnvironment({
        ...validEnvironment,
        LEARNING_FIRST_PLATFORM_ADMIN_REASON: '  ',
      }),
    ).toThrow();
  });

  it('should_reject_a_reason_with_control_characters', () => {
    expect(() =>
      parseLearningPlatformBootstrapEnvironment({
        ...validEnvironment,
        LEARNING_FIRST_PLATFORM_ADMIN_REASON: 'Approved\nwithout a clean audit reason',
      }),
    ).toThrow();
  });

  it('should_reject_a_non_postgres_database_url', () => {
    expect(() =>
      parseLearningPlatformBootstrapEnvironment({
        ...validEnvironment,
        DATABASE_URL: 'https://db',
      }),
    ).toThrow();
  });

  it('should_trim_the_selected_account_and_reason', () => {
    expect(
      parseLearningPlatformBootstrapEnvironment({
        ...validEnvironment,
        LEARNING_FIRST_PLATFORM_ADMIN_USER_ID: ' existing-account-id ',
        LEARNING_FIRST_PLATFORM_ADMIN_REASON: ' Approved initial moderation access ',
      }),
    ).toMatchObject({
      LEARNING_FIRST_PLATFORM_ADMIN_USER_ID: 'existing-account-id',
      LEARNING_FIRST_PLATFORM_ADMIN_REASON: 'Approved initial moderation access',
    });
  });
});
