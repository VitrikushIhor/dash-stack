import { computed, inject } from '@angular/core'
import {
  patchState,
  signalMethod,
  signalStore,
  withComputed,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals'
import {
  ACCESS_PORT,
  ApiError,
  ERROR_CODES,
  gqlResource,
  isRoleErrorCode,
} from '../../../shared/api'
import { ReviewLearningTestForModerationDocument } from '../../../shared/generated'
import { toTestReview } from '../model'

/** What one review request reads: the route's test ID and the submitted reason, nothing else. */
export type TestReviewRequest = { testId: string; reason: string | null }

/**
 * - `closed`: a role or session error; the shell shows the access banner or sign-in.
 * - `invalid-content`: the response arrived but its `LearningJSON` failed the Zod schema.
 */
export type ReviewViewState =
  | 'loading'
  | 'ready'
  | 'private'
  | 'reason-required'
  | 'not-found'
  | 'self-moderation'
  | 'closed'
  | 'network-error'
  | 'invalid-content'

export type TestReviewViewState = ReviewViewState

/** Backend code → screen state of a test or topic review (design README "Error codes and copy", m05). */
export function reviewErrorState(code: string | undefined): ReviewViewState {
  switch (code) {
    case ERROR_CODES.PRIVATE_REVIEW_REQUIRES_ADMIN:
      return 'private'
    case ERROR_CODES.INVALID_MODERATION_REVIEW_REASON:
      return 'reason-required'
    case ERROR_CODES.NOT_FOUND:
    case ERROR_CODES.BAD_REQUEST:
      return 'not-found'
    case ERROR_CODES.SELF_MODERATION_REVIEW:
    case ERROR_CODES.SELF_MODERATION_TOPIC_REVIEW:
      return 'self-moderation'
    case ERROR_CODES.UNAUTHORIZED:
      return 'closed'
    default:
      return isRoleErrorCode(code) ? 'closed' : 'network-error'
  }
}

export function codeOf(error: Error | undefined): string | undefined {
  return error instanceof ApiError ? error.code : undefined
}

type TestReviewStoreState = { request: TestReviewRequest | null }

/**
 * Test review (logic map §4, ARCHITECTURE.md §5.2). `reviewLearningTest` is an audited read: each
 * request writes `MODERATION_TEST_REVIEWED`. So the resource variables depend only on `request`,
 * which changes when the route's test ID changes or a reason is submitted; typing in a field never
 * reaches it, and nothing refetches on its own. Retry and "Review with reason" are explicit.
 */
export const TestReviewStore = signalStore(
  withState<TestReviewStoreState>({ request: null }),
  withProps(({ request }) => ({
    _resource: gqlResource(ReviewLearningTestForModerationDocument, () => {
      const current = request()
      return current === null ? undefined : { testId: current.testId, reason: current.reason }
    }),
    _access: inject(ACCESS_PORT),
  })),
  withComputed(({ _resource, _access, request }) => {
    const review = computed(() => {
      if (!_resource.hasValue()) return null
      const data = _resource.value()
      return data === undefined ? null : toTestReview(data.reviewLearningTest)
    })
    return {
      review,
      /** The reason the shown review was opened with (m07 banner for private content). */
      reviewReason: computed(() => request()?.reason ?? null),
      viewState: computed((): TestReviewViewState => {
        const status = _resource.status()
        if (status === 'error') return reviewErrorState(codeOf(_resource.error()))
        if (status !== 'resolved' && status !== 'local') return 'loading'
        return review() === null ? 'invalid-content' : 'ready'
      }),
      canPreviewLineage: computed(() => _access.can('canPreviewLineage')),
      canPurge: computed(() => _access.can('canPurge')),
    }
  }),
  withMethods((store) => ({
    /** Follows the route: a new test ID (with its navigation reason) starts one review request. */
    open: signalMethod<TestReviewRequest>((request) => patchState(store, { request })),
    /** "Review with reason": the submitted reason becomes part of the request. */
    submitReason(reason: string): void {
      const current = store.request()
      if (current === null) return
      const trimmed = reason.trim()
      if (current.reason === trimmed) store._resource.reload()
      else patchState(store, { request: { testId: current.testId, reason: trimmed } })
    },
    retry(): void {
      store._resource.reload()
    },
  }))
)
