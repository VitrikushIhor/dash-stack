import { computed, inject } from '@angular/core'
import { patchState, signalStore, withComputed, withMethods } from '@ngrx/signals'
import { map } from 'rxjs'
import { ERROR_CODES, GraphqlClient, isRoleErrorCode } from '../../../shared/api'
import { ResolveLearningModerationCaseForModerationDocument } from '../../../shared/generated'
import { requestIdle, withMutation } from '../../../shared/state'
import {
  CASE_RESOLUTION_CONFIRMATION,
  type ResolveCaseErrorState,
  type ResolveCaseReceipt,
  type ResolveCaseValues,
} from '../model'

/**
 * Backend code → resolve dialog state (m14, design README "Error codes and copy"). Anything without
 * its own copy is shown as "Couldn’t reach the server" with Retry: the same key makes the retry
 * safe, so the case is never resolved twice.
 */
export function resolveCaseErrorState(code: string | undefined): ResolveCaseErrorState {
  switch (code) {
    case ERROR_CODES.MODERATION_CASE_NOT_FOUND:
    case ERROR_CODES.NOT_FOUND:
      return 'not-found'
    case ERROR_CODES.MODERATION_CASE_NOT_OPEN:
      return 'not-open'
    case ERROR_CODES.SELF_OPENED_CASE_RESOLUTION:
      return 'self-opened'
    case ERROR_CODES.SELF_OWNED_CASE_RESOLUTION:
      return 'self-owned'
    case ERROR_CODES.MODERATION_CASE_SCOPE_UNRESOLVABLE:
      return 'scope-unresolvable'
    default:
      return isRoleErrorCode(code) ? 'role-required' : 'network'
  }
}

/**
 * `resolveLearningModerationCase` (logic map §8.1), the only write of `/cases/resolve`. Role codes
 * reach the shell through the interceptor's access port; self-moderation codes stay a dialog state.
 */
export const ResolveCaseStore = signalStore(
  withMutation('resolve', () => {
    const client = inject(GraphqlClient)
    return {
      run: (values: ResolveCaseValues, idempotencyKey: string) =>
        client
          .request(ResolveLearningModerationCaseForModerationDocument, {
            caseId: values.caseId,
            reason: values.reason,
            confirmation: CASE_RESOLUTION_CONFIRMATION,
            idempotencyKey,
          })
          .pipe(map((data) => data.resolveLearningModerationCase)),
      onSuccess: (result): ResolveCaseReceipt => ({
        caseId: result.caseId,
        state: result.state,
        closedAt: result.closedAt,
        evidenceExpiresAt: result.evidenceExpiresAt,
        liftedTestRestrictionCount: result.liftedTestRestrictionCount,
        liftedTopicRestrictionCount: result.liftedTopicRestrictionCount,
      }),
    }
  }),
  withComputed(({ status, error }) => ({
    errorState: computed((): ResolveCaseErrorState | null =>
      status() === 'error' ? resolveCaseErrorState(error()?.code) : null
    ),
  })),
  withMethods((store) => ({
    /** Hides a shown error when the dialog closes; the idempotency key is untouched. */
    dismissError(): void {
      if (store.status() === 'error') patchState(store, requestIdle())
    },
  }))
)
