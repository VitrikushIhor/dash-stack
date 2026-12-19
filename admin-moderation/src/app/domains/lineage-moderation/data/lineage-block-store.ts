import { computed, inject } from '@angular/core'
import {
  patchState,
  signalMethod,
  signalStore,
  withComputed,
  withFeature,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals'
import { EMPTY, map, tap, type Observable } from 'rxjs'
import { ACCESS_PORT, ERROR_CODES, GraphqlClient, isRoleErrorCode } from '../../../shared/api'
import {
  PreviewLineageBlockImpactForModerationDocument,
  type PreviewLineageBlockImpactForModerationQuery,
} from '../../../shared/generated'
import { withCursorPagination, withRequestStatus, type CursorPage } from '../../../shared/state'
import {
  LINEAGE_PREVIEW_MAX_PAGE_SIZE,
  LINEAGE_PREVIEW_PAGE_SIZE,
  hiddenTestCount,
  type LineageEntry,
  type LineagePreviewRequest,
  type LineageSummary,
  type LineageViewState,
} from '../model'

type LineagePreview =
  PreviewLineageBlockImpactForModerationQuery['previewLearningTestLineageBlockImpact']

/** What a later page failure means for pages that are already shown. */
export type LineagePageError = 'network' | 'changed'

/**
 * What AM4-F2's block dialog needs from the preview: the anchor, the impact text's N and the
 * first page's topology revision, sent as `expectedScopeRevision`.
 */
export type LineageBlockTarget = {
  testId: string
  totalTestCount: number
  rootLineageId: string
  expectedScopeRevision: number
}

/** Backend code → screen state of the lineage preview (design README "Error codes and copy", m09). */
export function lineageErrorState(code: string | undefined): LineageViewState {
  switch (code) {
    case ERROR_CODES.INVALID_MODERATION_REVIEW_REASON:
      return 'reason-required'
    case ERROR_CODES.SENIOR_MODERATION_ROLE_REQUIRED:
      return 'senior-required'
    case ERROR_CODES.SELF_OWNED_LINEAGE_PREVIEW:
    case ERROR_CODES.SELF_CASE_LINEAGE_PREVIEW:
      return 'self-moderation'
    case ERROR_CODES.NOT_FOUND:
    case ERROR_CODES.BAD_REQUEST:
      return 'not-found'
    case ERROR_CODES.UNAUTHORIZED:
      return 'closed'
    default:
      return isRoleErrorCode(code) ? 'closed' : 'network-error'
  }
}

function toLineageSummary(preview: LineagePreview): LineageSummary {
  return {
    totalTestCount: preview.totalTestCount,
    blockedTestCount: preview.blockedTestCount,
    rootLineageId: preview.rootLineageId,
    scopeRevision: preview.scopeRevision,
  }
}

function toCursorPage(preview: LineagePreview): CursorPage<LineageEntry> {
  return {
    items: preview.entries.map((entry) => ({
      testId: entry.testId,
      title: entry.title,
      authorUserId: entry.authorUserId ?? null,
      visibility: entry.visibility,
      isRestricted: entry.isRestricted,
    })),
    hasNextPage: preview.hasNextPage,
    endCursor: preview.endCursor ?? null,
    scopeRevision: String(preview.scopeRevision),
  }
}

type LineageBlockStoreState = {
  request: LineagePreviewRequest | null
  summary: LineageSummary | null
}

/**
 * Lineage block preview (logic map §6, ARCHITECTURE.md §6). Every page is an audited read
 * (`MODERATION_LINEAGE_BLOCK_PREVIEWED`), so a request is sent only when the page opens, on
 * "Load more", Refresh, Retry and "Preview with reason"; typing a reason sends nothing.
 *
 * The summary (N, blocked count, root, revision) comes from the first page. A later page with
 * another `scopeRevision` is not appended (`lineageChanged`); Refresh starts again at page 1.
 */
export const LineageBlockStore = signalStore(
  withState<LineageBlockStoreState>({ request: null, summary: null }),
  withRequestStatus(),
  withFeature((store) =>
    withCursorPagination<LineageEntry>(() => {
      const client = inject(GraphqlClient)
      return {
        pageSize: LINEAGE_PREVIEW_PAGE_SIZE,
        load: ({ cursor, pageSize }): Observable<CursorPage<LineageEntry>> => {
          const request = store.request()
          if (request === null) return EMPTY
          return client
            .request(PreviewLineageBlockImpactForModerationDocument, {
              testId: request.testId,
              first: Math.min(pageSize, LINEAGE_PREVIEW_MAX_PAGE_SIZE),
              afterTestId: cursor,
              reason: request.reason,
            })
            .pipe(
              map((data) => data.previewLearningTestLineageBlockImpact),
              tap((preview) => {
                if (cursor === null) patchState(store, { summary: toLineageSummary(preview) })
              }),
              map(toCursorPage)
            )
        },
      }
    })
  ),
  withProps(() => ({ _access: inject(ACCESS_PORT) })),
  withComputed(
    ({ status, error, summary, items, hasNextPage, lineageChanged, request, _access }) => {
      const errorState = computed((): LineageViewState | null =>
        status() === 'error' ? lineageErrorState(error()?.code) : null
      )
      /** A failed later page keeps the loaded pages on screen. */
      const pageError = computed((): LineagePageError | null => {
        if (summary() === null) return null
        switch (errorState()) {
          case 'network-error':
            return 'network'
          case 'not-found':
            return 'changed'
          default:
            return null
        }
      })
      const scopeChanged = computed(() => lineageChanged() || pageError() === 'changed')
      const blockTarget = computed((): LineageBlockTarget | null => {
        const current = summary()
        const anchor = request()
        if (current === null || anchor === null) return null
        return {
          testId: anchor.testId,
          totalTestCount: current.totalTestCount,
          rootLineageId: current.rootLineageId,
          expectedScopeRevision: current.scopeRevision,
        }
      })
      return {
        pageError,
        scopeChanged,
        blockTarget,
        viewState: computed((): LineageViewState => {
          const failed = errorState()
          if (failed !== null && pageError() === null) return failed
          return summary() === null ? 'loading' : 'ready'
        }),
        /** `K` hidden tests, or `null` until the last page is loaded. */
        hiddenCount: computed(() => {
          const current = summary()
          if (current === null || scopeChanged()) return null
          return hiddenTestCount(current.totalTestCount, items().length, hasNextPage())
        }),
        isAlreadyBlocked: computed(() => (summary()?.blockedTestCount ?? 0) > 0),
        /** An empty page that still has a next one: "Load more", never the empty state. */
        isEmptyPageWithMore: computed(() => items().length === 0 && hasNextPage()),
        canLoadMore: computed(() => hasNextPage() && !scopeChanged()),
        canBlock: computed(() => _access.can('canBlock')),
        canResolve: computed(() => _access.can('canResolve')),
        isBlockDisabled: computed(
          () => blockTarget() === null || (summary()?.blockedTestCount ?? 0) > 0 || scopeChanged()
        ),
      }
    }
  ),
  withMethods((store) => {
    const refresh = (): void => {
      patchState(store, { summary: null })
      store.reset()
    }
    return {
      /** Follows the route: a new test ID starts the preview again at page 1, without a reason. */
      open: signalMethod<string>((testId) => {
        patchState(store, { request: { testId, reason: null } })
        refresh()
      }),
      refresh,
      /** "Preview with reason": the submitted reason is sent with this and every later page. */
      submitReason(reason: string): void {
        const current = store.request()
        if (current === null) return
        patchState(store, { request: { testId: current.testId, reason: reason.trim() } })
        refresh()
      },
      /** Retries the page that failed: the first page again, or the next page after the loaded ones. */
      retry(): void {
        if (store.summary() === null) refresh()
        else store.loadMore()
      },
    }
  })
)
