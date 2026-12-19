import { computed, inject } from '@angular/core'
import { signalStore, withComputed, withMethods, withProps } from '@ngrx/signals'
import { map, type Observable } from 'rxjs'
import { ACCESS_PORT, GraphqlClient, isRoleErrorCode } from '../../../shared/api'
import {
  LearningPlatformAuditEventsForAdministrationDocument,
  type LearningPlatformAuditEventsForAdministrationQuery,
} from '../../../shared/generated'
import { withCursorPagination, withRequestStatus, type CursorPage } from '../../../shared/state'
import { AUDIT_MAX_PAGE_SIZE, AUDIT_PAGE_SIZE, type AuditEvent } from '../model'

type AuditEventPage =
  LearningPlatformAuditEventsForAdministrationQuery['learningPlatformAuditEvents']

/**
 * Screen state of the audit log. `empty` is only reached when no page is left; a failed later page
 * keeps the rows and shows `pageError`.
 */
export type AuditLogViewState = 'loading' | 'ready' | 'empty' | 'network-error' | 'admin-required'

function toCursorPage(page: AuditEventPage): CursorPage<AuditEvent> {
  return {
    items: page.events.map((event) => ({ ...event })),
    hasNextPage: page.hasNextPage,
    endCursor: page.endCursor ?? null,
  }
}

/**
 * Platform audit events (logic map §10.4, m19): cursor pages of 50, newest first. The backend may
 * audit every read, so a page is requested only when the page opens, on "Load more" and on Retry;
 * nothing refetches on its own.
 */
export const AuditLogStore = signalStore(
  withRequestStatus(),
  withCursorPagination<AuditEvent>(() => {
    const client = inject(GraphqlClient)
    return {
      pageSize: AUDIT_PAGE_SIZE,
      load: ({ cursor, pageSize }): Observable<CursorPage<AuditEvent>> =>
        client
          .request(LearningPlatformAuditEventsForAdministrationDocument, {
            first: Math.min(pageSize, AUDIT_MAX_PAGE_SIZE),
            after: cursor,
          })
          .pipe(map((data) => toCursorPage(data.learningPlatformAuditEvents))),
    }
  }),
  withProps(() => ({ _access: inject(ACCESS_PORT) })),
  withComputed(({ items, status, error, hasNextPage, _access }) => {
    const failed = computed(() => status() === 'error')
    return {
      /** "Resolve case…" needs the role that can resolve cases (§9). */
      canResolve: computed(() => _access.can('canResolve')),
      viewState: computed((): AuditLogViewState => {
        if (items().length > 0) return 'ready'
        if (failed()) return isRoleErrorCode(error()?.code) ? 'admin-required' : 'network-error'
        if (status() !== 'success') return 'loading'
        return hasNextPage() ? 'ready' : 'empty'
      }),
      /** A later page failed: the loaded rows stay, an inline alert offers Retry. */
      pageError: computed(() => failed() && items().length > 0),
    }
  }),
  withMethods((store) => ({
    /** First page; also Retry for a failed page (the same cursor). */
    load(): void {
      store.loadMore()
    },
  }))
)
