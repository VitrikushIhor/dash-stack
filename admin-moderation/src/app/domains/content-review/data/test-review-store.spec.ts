import { describe, expect, it } from 'vitest'
import { ERROR_CODES } from '../../../shared/api'
import { reviewErrorState, type TestReviewViewState } from './test-review-store'

describe('reviewErrorState', () => {
  it.each<[string | undefined, TestReviewViewState]>([
    [ERROR_CODES.PRIVATE_REVIEW_REQUIRES_ADMIN, 'private'],
    [ERROR_CODES.INVALID_MODERATION_REVIEW_REASON, 'reason-required'],
    [ERROR_CODES.NOT_FOUND, 'not-found'],
    [ERROR_CODES.BAD_REQUEST, 'not-found'],
    [ERROR_CODES.SELF_MODERATION_REVIEW, 'self-moderation'],
    [ERROR_CODES.SELF_MODERATION_TOPIC_REVIEW, 'self-moderation'],
    [ERROR_CODES.MODERATION_ROLE_REQUIRED, 'closed'],
    [ERROR_CODES.UNAUTHORIZED, 'closed'],
    [ERROR_CODES.NETWORK_ERROR, 'network-error'],
    [ERROR_CODES.TIMEOUT, 'network-error'],
    ['INTERNAL_SERVER_ERROR', 'network-error'],
    [undefined, 'network-error'],
  ])('should map %s to %s', (code, state) => {
    expect(reviewErrorState(code)).toBe(state)
  })
})
