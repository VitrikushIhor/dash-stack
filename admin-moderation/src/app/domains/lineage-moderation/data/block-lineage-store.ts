import { computed, inject } from '@angular/core'
import { patchState, signalStore, withComputed, withMethods } from '@ngrx/signals'
import { map } from 'rxjs'
import { ERROR_CODES, GraphqlClient, isRoleErrorCode } from '../../../shared/api'
import { BlockLearningTestLineageForModerationDocument } from '../../../shared/generated'
import { requestIdle, withMutation } from '../../../shared/state'
import {
  LINEAGE_BLOCK_CONFIRMATION,
  type BlockLineageErrorState,
  type BlockLineageReceipt,
  type BlockLineageValues,
} from '../model'

/**
 * Backend code → block dialog state (m11, design README "Error codes and copy"). Anything without
 * its own copy is shown as "The request did not finish." with Retry: the same key makes the retry
 * safe, so it never applies the block twice.
 */
export function blockLineageErrorState(code: string | undefined): BlockLineageErrorState {
  switch (code) {
    case ERROR_CODES.LINEAGE_BLOCK_SCOPE_CHANGED:
    case ERROR_CODES.LINEAGE_BLOCK_MEMBERSHIP_CHANGED:
      return 'changed'
    case ERROR_CODES.LINEAGE_ALREADY_BLOCKED:
      return 'already-blocked'
    case ERROR_CODES.SELF_OWNED_LINEAGE_BLOCK:
    case ERROR_CODES.SELF_CASE_LINEAGE_BLOCK:
      return 'self-moderation'
    case ERROR_CODES.NOT_FOUND:
      return 'not-found'
    default:
      return isRoleErrorCode(code) ? 'role-required' : 'network'
  }
}

/**
 * `blockLearningTestLineage` (logic map §7). The only write of the lineage page, so it has its own
 * store next to `LineageBlockStore` (one mutation per store). Role codes reach the shell through the
 * interceptor's access port; self-moderation codes stay a dialog state here.
 */
export const BlockLineageStore = signalStore(
  withMutation('block', () => {
    const client = inject(GraphqlClient)
    return {
      run: (values: BlockLineageValues, idempotencyKey: string) =>
        client
          .request(BlockLearningTestLineageForModerationDocument, {
            testId: values.testId,
            expectedScopeRevision: values.expectedScopeRevision,
            reason: values.reason,
            confirmation: LINEAGE_BLOCK_CONFIRMATION,
            idempotencyKey,
          })
          .pipe(map((data) => data.blockLearningTestLineage)),
      onSuccess: (result): BlockLineageReceipt => ({
        caseId: result.caseId,
        affectedTestCount: result.affectedTestCount,
        rootLineageId: result.rootLineageId,
        scopeRevision: result.scopeRevision,
      }),
    }
  }),
  withComputed(({ status, error }) => ({
    errorState: computed((): BlockLineageErrorState | null =>
      status() === 'error' ? blockLineageErrorState(error()?.code) : null
    ),
  })),
  withMethods((store) => ({
    /**
     * Hides a shown error, e.g. when the dialog closes. The idempotency key is untouched, so
     * confirming the same values again still reuses it.
     */
    dismissError(): void {
      if (store.status() === 'error') patchState(store, requestIdle())
    },
  }))
)
