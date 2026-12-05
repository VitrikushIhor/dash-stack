import {
  canOpenLearningTest,
  isLearningOpeningExpired,
  isLearningOperationReceiptExpired,
  shouldCountLearningTestOpening,
} from '../../../domain/policies/learning-test-opening.policy';

const publishedPublicTest = {
  deletedAt: null,
  topicId: null,
  currentVersionId: 'version-1',
  visibility: 'PUBLIC',
  ownerUserId: 'owner-1',
} as const;

describe('Learning test opening policy', () => {
  it('should_allow_a_guest_to_open_a_published_public_standalone_test', () => {
    expect(canOpenLearningTest(publishedPublicTest)).toBe(true);
  });

  it('should_allow_the_owner_to_preview_a_private_standalone_test', () => {
    expect(canOpenLearningTest({ ...publishedPublicTest, visibility: 'PRIVATE' }, 'owner-1')).toBe(
      true,
    );
  });

  it('should_deny_guests_private_unpublished_embedded_and_deleted_tests', () => {
    expect(canOpenLearningTest({ ...publishedPublicTest, visibility: 'PRIVATE' })).toBe(false);
    expect(canOpenLearningTest({ ...publishedPublicTest, currentVersionId: null })).toBe(false);
    expect(canOpenLearningTest({ ...publishedPublicTest, topicId: 'topic-1' })).toBe(false);
    expect(canOpenLearningTest({ ...publishedPublicTest, deletedAt: new Date() })).toBe(false);
  });

  it('should_count_only_ordinary_non_preview_openings', () => {
    expect(
      shouldCountLearningTestOpening({ isAuthorPreview: false, excludeFromViewCount: false }),
    ).toBe(true);
    expect(
      shouldCountLearningTestOpening({ isAuthorPreview: true, excludeFromViewCount: false }),
    ).toBe(false);
    expect(
      shouldCountLearningTestOpening({ isAuthorPreview: false, excludeFromViewCount: true }),
    ).toBe(false);
  });

  it('should_check_opening_and_receipt_expiry_at_the_deadline', () => {
    const deadline = new Date('2026-11-10T12:00:00.000Z');
    expect(isLearningOpeningExpired(deadline, deadline)).toBe(true);
    expect(isLearningOperationReceiptExpired(deadline, deadline)).toBe(true);
    expect(isLearningOpeningExpired(deadline, new Date(deadline.getTime() - 1))).toBe(false);
  });
});
