import { computed, inject } from '@angular/core'
import { patchState, signalStore, withComputed, withMethods } from '@ngrx/signals'
import { map, tap } from 'rxjs'
import { ACCESS_PORT, GraphqlClient } from '../../../shared/api'
import { RevokeLearningPlatformRoleForAdministrationDocument } from '../../../shared/generated'
import { requestIdle, withMutation } from '../../../shared/state'
import {
  ROLE_CHANGE_CONFIRMATION,
  type RevokeRoleValues,
  type RoleErrorState,
  type RoleReceipt,
} from '../model'
import { roleErrorState } from './role-error-state'
import { RolesStore } from './roles-store'

/**
 * `revokeLearningPlatformRole` (logic map §10.3). A success removes the row from `RolesStore`.
 * When administrators revoke their own role, the shell's access-loss flow runs right away (AM2-F2:
 * re-read the role, banner, guards close `/roles`).
 */
export const RevokeRoleStore = signalStore(
  withMutation('revoke', () => {
    const client = inject(GraphqlClient)
    const roles = inject(RolesStore)
    const access = inject(ACCESS_PORT)
    return {
      run: (values: RevokeRoleValues, idempotencyKey: string) =>
        client
          .request(RevokeLearningPlatformRoleForAdministrationDocument, {
            targetUserId: values.targetUserId,
            expectedRevision: values.expectedRevision,
            reason: values.reason,
            confirmation: ROLE_CHANGE_CONFIRMATION,
            idempotencyKey,
          })
          .pipe(
            map((data) => data.revokeLearningPlatformRole),
            tap(() => {
              roles.removeAssignment(values.targetUserId)
              if (values.targetUserId === access.currentUserId()) access.reloadAccess()
            })
          ),
      onSuccess: (_result, values): RoleReceipt => ({
        kind: 'revoked',
        userId: values.targetUserId,
        role: null,
        revision: null,
      }),
    }
  }),
  withComputed(({ status, error }) => ({
    errorState: computed((): RoleErrorState | null =>
      status() === 'error' ? roleErrorState(error()?.code) : null
    ),
  })),
  withMethods((store) => ({
    /** Hides a shown error (dialog closed or opened for another row); the key is untouched. */
    dismissError(): void {
      if (store.status() === 'error') patchState(store, requestIdle())
    },
  }))
)
