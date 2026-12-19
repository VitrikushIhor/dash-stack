import { computed, inject } from '@angular/core'
import { patchState, signalStore, withComputed, withMethods, withProps } from '@ngrx/signals'
import { map } from 'rxjs'
import { ACCESS_PORT, ERROR_CODES, GraphqlClient, isRoleErrorCode } from '../../../shared/api'
import { PurgeLearningContentForModerationDocument } from '../../../shared/generated'
import { requestIdle, withMutation } from '../../../shared/state'
import {
  PURGE_CONFIRMATION,
  PURGE_TARGET_KINDS,
  type PurgeErrorState,
  type PurgeReceipt,
  type PurgeValues,
} from '../model'

/**
 * Backend code → delete dialog state (m16, design README "Error codes and copy"). Anything without
 * its own copy is shown as "Couldn’t reach the server" with Retry: the same key makes the retry
 * safe, so nothing is deleted twice.
 */
export function purgeErrorState(code: string | undefined): PurgeErrorState {
  switch (code) {
    case ERROR_CODES.CONTENT_PURGE_UNDER_MODERATION:
      return 'under-moderation'
    case ERROR_CODES.CONTENT_PURGE_RETAINED_AS_EVIDENCE:
      return 'retained-as-evidence'
    case ERROR_CODES.CONTENT_PURGE_PINNED_IN_TOPIC:
      return 'pinned-in-topic'
    case ERROR_CODES.SELF_OWNED_CONTENT_PURGE:
      return 'self-owned'
    case ERROR_CODES.NOT_FOUND:
      return 'not-found'
    default:
      return isRoleErrorCode(code) ? 'role-required' : 'network'
  }
}

/**
 * `purgeLearningContent` (logic map §8.2), the only write of `/deletion`. One mutation serves both
 * kinds (`targetKind` is an argument), so the page keeps one store. Role codes reach the shell
 * through the interceptor's access port; self-owned content stays a dialog state.
 */
export const PurgeContentStore = signalStore(
  withMutation('purge', () => {
    const client = inject(GraphqlClient)
    return {
      run: (values: PurgeValues, idempotencyKey: string) =>
        client
          .request(PurgeLearningContentForModerationDocument, {
            targetKind: PURGE_TARGET_KINDS[values.kind],
            targetId: values.targetId,
            reason: values.reason,
            confirmation: PURGE_CONFIRMATION,
            idempotencyKey,
          })
          .pipe(map((data) => data.purgeLearningContent)),
      onSuccess: (result): PurgeReceipt => ({
        targetKind: result.targetKind,
        targetId: result.targetId,
        purgedAt: result.purgedAt,
        purgedTestCount: result.purgedTestCount,
        deletedAttemptCount: result.deletedAttemptCount,
      }),
    }
  }),
  withProps(() => ({ _access: inject(ACCESS_PORT) })),
  withComputed(({ status, error, _access }) => ({
    /** "Resolve case…" in the under-moderation alert needs `canResolve`. */
    canResolve: computed(() => _access.can('canResolve')),
    errorState: computed((): PurgeErrorState | null =>
      status() === 'error' ? purgeErrorState(error()?.code) : null
    ),
  })),
  withMethods((store) => ({
    /** Hides a shown error when the dialog closes; the idempotency key is untouched. */
    dismissError(): void {
      if (store.status() === 'error') patchState(store, requestIdle())
    },
  }))
)
