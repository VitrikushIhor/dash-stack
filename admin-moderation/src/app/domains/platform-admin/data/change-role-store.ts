import { computed, inject } from '@angular/core'
import { patchState, signalStore, withComputed, withMethods } from '@ngrx/signals'
import { map, tap } from 'rxjs'
import { ACCESS_PORT, GraphqlClient } from '../../../shared/api'
import { ChangeLearningPlatformRoleForAdministrationDocument } from '../../../shared/generated'
import { requestIdle, withMutation } from '../../../shared/state'
import {
  ROLE_CHANGE_CONFIRMATION,
  type ChangeRoleValues,
  type RoleErrorState,
  type RoleReceipt,
} from '../model'
import { roleErrorState } from './role-error-state'
import { RolesStore } from './roles-store'

/**
 * `changeLearningPlatformRole` (logic map §10.2): "Assign role…" and "Change role…". It has its own
 * store next to `RolesStore` (one mutation per store). A success updates the row in `RolesStore`
 * without reloading the list. An administrator who takes the administrator role from themselves
 * loses access at once, so the shell's access-loss flow runs (§8.3).
 */
export const ChangeRoleStore = signalStore(
  withMutation('change', () => {
    const client = inject(GraphqlClient)
    const roles = inject(RolesStore)
    const access = inject(ACCESS_PORT)
    return {
      run: (values: ChangeRoleValues, idempotencyKey: string) =>
        client
          .request(ChangeLearningPlatformRoleForAdministrationDocument, {
            targetUserId: values.targetUserId,
            role: values.role,
            expectedRevision: values.expectedRevision,
            reason: values.reason,
            confirmation: ROLE_CHANGE_CONFIRMATION,
            idempotencyKey,
          })
          .pipe(
            map((data) => data.changeLearningPlatformRole),
            tap((result) => {
              const role = result.role ?? values.role
              if (result.revision !== null) {
                roles.applyAssignment({
                  userId: values.targetUserId,
                  role,
                  revision: result.revision,
                })
              }
              const isOwn = values.targetUserId === access.currentUserId()
              if (isOwn && result.changed && role !== 'PLATFORM_ADMIN') access.reloadAccess()
            })
          ),
      onSuccess: (result, values): RoleReceipt => {
        let kind: RoleReceipt['kind'] = 'unchanged'
        if (result.changed) kind = values.expectedRevision === null ? 'assigned' : 'changed'
        return {
          kind,
          userId: values.targetUserId,
          role: result.role ?? values.role,
          revision: result.revision ?? null,
        }
      },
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
