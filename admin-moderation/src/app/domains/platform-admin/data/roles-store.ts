import { computed, inject } from '@angular/core'
import { patchState, signalStore, withComputed, withMethods, withProps } from '@ngrx/signals'
import { map, type Observable } from 'rxjs'
import { ACCESS_PORT, GraphqlClient, isRoleErrorCode } from '../../../shared/api'
import {
  LearningPlatformRoleAssignmentsForAdministrationDocument,
  type LearningPlatformRoleAssignmentsForAdministrationQuery,
} from '../../../shared/generated'
import { withCursorPagination, withRequestStatus, type CursorPage } from '../../../shared/state'
import {
  ROLE_MAX_PAGE_SIZE,
  ROLE_PAGE_SIZE,
  insertionIndex,
  type RoleAssignment,
  type RoleRow,
} from '../model'

type AssignmentPage =
  LearningPlatformRoleAssignmentsForAdministrationQuery['learningPlatformRoleAssignments']

/** Screen state of the roles list: a failed later page keeps the rows and shows `pageError`. */
export type RolesViewState = 'loading' | 'ready' | 'network-error' | 'admin-required'

function toCursorPage(page: AssignmentPage): CursorPage<RoleAssignment> {
  return {
    items: page.assignments.map(({ userId, role, revision }) => ({ userId, role, revision })),
    hasNextPage: page.hasNextPage,
    endCursor: page.endCursor ?? null,
  }
}

/**
 * Platform role assignments (logic map §10.1, m17): cursor pages of 50 sorted by user ID, more only
 * on "Load more". A role write updates or removes its row in place (`applyAssignment`,
 * `removeAssignment`), so the list is never reloaded after a success; "Reload" after a revision
 * conflict starts again at page 1.
 */
export const RolesStore = signalStore(
  withRequestStatus(),
  withCursorPagination<RoleAssignment>(() => {
    const client = inject(GraphqlClient)
    return {
      pageSize: ROLE_PAGE_SIZE,
      load: ({ cursor, pageSize }): Observable<CursorPage<RoleAssignment>> =>
        client
          .request(LearningPlatformRoleAssignmentsForAdministrationDocument, {
            first: Math.min(pageSize, ROLE_MAX_PAGE_SIZE),
            afterUserId: cursor,
          })
          .pipe(map((data) => toCursorPage(data.learningPlatformRoleAssignments))),
    }
  }),
  withProps(() => ({ _access: inject(ACCESS_PORT) })),
  withComputed(({ items, status, error, _access }) => {
    const currentUserId = computed(() => _access.currentUserId())
    const failed = computed(() => status() === 'error')
    return {
      currentUserId,
      rows: computed((): readonly RoleRow[] => {
        const me = currentUserId()
        return items().map((item) => ({ ...item, isCurrentUser: item.userId === me }))
      }),
      viewState: computed((): RolesViewState => {
        if (items().length > 0) return 'ready'
        if (failed()) return isRoleErrorCode(error()?.code) ? 'admin-required' : 'network-error'
        return status() === 'success' ? 'ready' : 'loading'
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
    /** "Reload" after a revision conflict: back to page 1 with fresh revisions. */
    reload(): void {
      store.reset()
    },
    find(userId: string): RoleAssignment | null {
      return store.items().find((item) => item.userId === userId) ?? null
    },
    /**
     * A successful assign or change: replaces the row, or inserts it in user ID order when it
     * belongs to the loaded range. A row past the last loaded one arrives with a later page.
     */
    applyAssignment(assignment: RoleAssignment): void {
      const items = store.items()
      const existing = items.findIndex((item) => item.userId === assignment.userId)
      if (existing !== -1) {
        patchState(store, {
          items: items.map((item, i) => (i === existing ? assignment : item)),
        })
        return
      }
      const index = insertionIndex(items, assignment.userId, store.hasNextPage())
      if (index === null) return
      patchState(store, { items: [...items.slice(0, index), assignment, ...items.slice(index)] })
    },
    /** A successful revoke: the row leaves the table. */
    removeAssignment(userId: string): void {
      patchState(store, { items: store.items().filter((item) => item.userId !== userId) })
    },
  }))
)
