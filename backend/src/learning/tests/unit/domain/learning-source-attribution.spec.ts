import { toLearningSourceAttribution } from '../../../domain/tests/learning-source-attribution';

describe('toLearningSourceAttribution', () => {
  it('should_hide_profile_details_when_the_source_author_is_deleted', () => {
    expect(
      toLearningSourceAttribution({
        firstName: 'Former',
        lastName: 'Author',
        avatar: 'avatars/avatar.png',
        deletedAt: new Date('2026-12-09T00:00:00.000Z'),
      }),
    ).toEqual({ displayName: 'Deleted user', avatarKey: null });
  });

  it('should_return_only_the_display_name_and_avatar_for_an_active_author', () => {
    expect(
      toLearningSourceAttribution({
        firstName: 'Active',
        lastName: 'Author',
        avatar: 'avatars/avatar.png',
        deletedAt: null,
      }),
    ).toEqual({ displayName: 'Active Author', avatarKey: 'avatars/avatar.png' });
  });

  it('should_use_the_fallback_label_when_the_author_has_no_name', () => {
    expect(
      toLearningSourceAttribution({
        firstName: ' ',
        lastName: null,
        avatar: '  ',
        deletedAt: null,
      }),
    ).toEqual({ displayName: 'Learning author', avatarKey: null });
  });

  it('should_trim_and_return_a_single_author_name', () => {
    expect(
      toLearningSourceAttribution({
        firstName: '  Ada  ',
        lastName: null,
        avatar: null,
        deletedAt: null,
      }),
    ).toEqual({ displayName: 'Ada', avatarKey: null });
  });

  it('should_treat_a_missing_author_as_deleted', () => {
    expect(toLearningSourceAttribution(null)).toEqual({
      displayName: 'Deleted user',
      avatarKey: null,
    });
  });
});
