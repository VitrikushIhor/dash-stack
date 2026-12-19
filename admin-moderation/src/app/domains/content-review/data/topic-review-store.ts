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
import { ACCESS_PORT, gqlResource } from '../../../shared/api'
import { ReviewLearningTopicForModerationDocument } from '../../../shared/generated'
import { toTopicReview } from '../model'
import { codeOf, reviewErrorState, type ReviewViewState } from './test-review-store'

/** What one review request reads: the route's topic ID and the submitted reason, nothing else. */
export type TopicReviewRequest = { topicId: string; reason: string | null }

type TopicReviewStoreState = { request: TopicReviewRequest | null }

/**
 * Topic review (logic map §5, ARCHITECTURE.md §5.2), the same pattern as `TestReviewStore`:
 * `reviewLearningTopic` is an audited read (`MODERATION_TOPIC_REVIEWED`), so the resource reads
 * only `request`. It changes when the route's topic ID changes or a reason is submitted; typing,
 * switching tabs, opening exercises or the `?exercise=` highlight never send a request.
 */
export const TopicReviewStore = signalStore(
  withState<TopicReviewStoreState>({ request: null }),
  withProps(({ request }) => ({
    _resource: gqlResource(ReviewLearningTopicForModerationDocument, () => {
      const current = request()
      return current === null ? undefined : { topicId: current.topicId, reason: current.reason }
    }),
    _access: inject(ACCESS_PORT),
  })),
  withComputed(({ _resource, _access, request }) => {
    const review = computed(() => {
      if (!_resource.hasValue()) return null
      const data = _resource.value()
      return data === undefined ? null : toTopicReview(data.reviewLearningTopic)
    })
    return {
      review,
      /** The reason the shown review was opened with; media requests send the same one. */
      reviewReason: computed(() => request()?.reason ?? null),
      viewState: computed((): ReviewViewState => {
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
    /** Follows the route: a new topic ID (with its navigation reason) starts one review request. */
    open: signalMethod<TopicReviewRequest>((request) => patchState(store, { request })),
    /** "Review with reason": the submitted reason becomes part of the request. */
    submitReason(reason: string): void {
      const current = store.request()
      if (current === null) return
      const trimmed = reason.trim()
      if (current.reason === trimmed) store._resource.reload()
      else patchState(store, { request: { topicId: current.topicId, reason: trimmed } })
    },
    retry(): void {
      store._resource.reload()
    },
  }))
)
