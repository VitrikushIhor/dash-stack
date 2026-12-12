import { BadRequestException, ForbiddenException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import {
  LEARNING_TEST_VISIBILITY,
  type LearningTestVisibility,
} from '../enums/learning-test-visibility';
import {
  LEARNING_PLATFORM_ROLE,
  type LearningPlatformRole,
} from '../platform/learning-platform-role';
import { isValidModerationReviewReason } from './is-valid-review-reason';
import { LEARNING_MODERATION_REVIEW } from './learning-moderation';

// Embedded topic tests have no visibility, so only standalone content matches.
const REVIEWABLE_VISIBILITIES: readonly string[] = [
  LEARNING_TEST_VISIBILITY.PUBLIC,
  LEARNING_TEST_VISIBILITY.UNLISTED,
  LEARNING_TEST_VISIBILITY.PRIVATE,
];

export function isReviewableVisibility(
  visibility: string | null,
): visibility is LearningTestVisibility {
  return visibility !== null && REVIEWABLE_VISIBILITIES.includes(visibility);
}

// Every platform role may moderate; private content additionally needs an administrator and a reason.
export function assertCanReviewVisibility(
  visibility: LearningTestVisibility,
  role: LearningPlatformRole,
  reason: string | null,
): void {
  if (visibility !== LEARNING_TEST_VISIBILITY.PRIVATE) return;
  if (role !== LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN) {
    throw new ForbiddenException(LEARNING_ERRORS.PRIVATE_REVIEW_REQUIRES_ADMIN);
  }
  if (!isValidModerationReviewReason(reason ?? '')) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
  }
}

export function moderationReviewAuditReason(
  visibility: LearningTestVisibility,
  reason: string | null,
): string {
  if (visibility === LEARNING_TEST_VISIBILITY.PRIVATE && reason !== null) return reason.trim();
  return LEARNING_MODERATION_REVIEW.PUBLIC_REVIEW_REASON;
}

// An embedded test inherits the visibility of its topic.
export function effectiveReviewVisibility(
  testVisibility: string | null,
  topicVisibility: string | null | undefined,
): LearningTestVisibility | null {
  const visibility = testVisibility ?? topicVisibility ?? null;
  return isReviewableVisibility(visibility) ? visibility : null;
}

export function isVisibleToReviewer(
  visibility: LearningTestVisibility | null,
  hasPrivateReviewAccess: boolean,
): visibility is LearningTestVisibility {
  if (visibility === null) return false;
  return visibility !== LEARNING_TEST_VISIBILITY.PRIVATE || hasPrivateReviewAccess;
}

// Lineage previews show private or unpublished anchors to senior staff only as aggregates;
// an administrator reaching for private details must still give a valid reason.
export function assertCanPreviewLineageAnchor(
  visibility: LearningTestVisibility | null,
  role: LearningPlatformRole,
  reason: string | null,
): void {
  const needsReason = [
    visibility === LEARNING_TEST_VISIBILITY.PRIVATE,
    role === LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN,
  ].every(Boolean);
  if (needsReason && !isValidModerationReviewReason(reason ?? '')) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
  }
}
