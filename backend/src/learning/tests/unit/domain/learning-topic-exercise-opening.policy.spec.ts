import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';
import { canOpenLearningTopicExercise } from '../../../domain/policies/learning-topic-exercise-opening.policy';

const accessibleExercise = {
  topicId: 'topic-1',
  ownerUserId: 'owner-1',
  visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
  deletedAt: null,
  publishedAt: new Date('2026-12-01T00:00:00.000Z'),
  currentVersionId: 'topic-version-2',
  topicHasActiveRestriction: false,
  testTopicId: 'topic-1',
  testDeletedAt: null,
  isMemberOfCurrentPublication: true,
};

describe('canOpenLearningTopicExercise', () => {
  it('should_allow_a_guest_to_open_an_exercise_in_the_current_public_topic', () => {
    expect(canOpenLearningTopicExercise(accessibleExercise)).toBe(true);
  });

  it('should_allow_the_topic_owner_to_preview_a_private_topic_exercise', () => {
    expect(
      canOpenLearningTopicExercise(
        { ...accessibleExercise, visibility: LEARNING_TEST_VISIBILITY.PRIVATE },
        'owner-1',
      ),
    ).toBe(true);
  });

  it('should_deny_a_guest_when_the_exercise_is_detached_from_its_topic', () => {
    expect(canOpenLearningTopicExercise({ ...accessibleExercise, testTopicId: null })).toBe(false);
  });

  it('should_deny_an_exercise_removed_from_the_current_topic_publication', () => {
    expect(
      canOpenLearningTopicExercise({ ...accessibleExercise, isMemberOfCurrentPublication: false }),
    ).toBe(false);
  });

  it('should_deny_an_exercise_when_its_topic_is_restricted', () => {
    expect(
      canOpenLearningTopicExercise({ ...accessibleExercise, topicHasActiveRestriction: true }),
    ).toBe(false);
  });

  it('should_deny_unpublished_or_deleted_topic_content', () => {
    expect(canOpenLearningTopicExercise({ ...accessibleExercise, publishedAt: null })).toBe(false);
    expect(
      canOpenLearningTopicExercise({
        ...accessibleExercise,
        deletedAt: new Date('2026-12-01T00:00:00.000Z'),
      }),
    ).toBe(false);
  });

  it('should_deny_a_non_owner_from_a_private_topic', () => {
    expect(
      canOpenLearningTopicExercise(
        { ...accessibleExercise, visibility: LEARNING_TEST_VISIBILITY.PRIVATE },
        'other-user',
      ),
    ).toBe(false);
  });
});
