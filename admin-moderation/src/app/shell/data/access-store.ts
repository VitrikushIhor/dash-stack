import { computed, inject } from '@angular/core'
import { DOCUMENT } from '@angular/common'
import { NavigationEnd, Router } from '@angular/router'
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals'
import { rxMethod } from '@ngrx/signals/rxjs-interop'
import {
  EMPTY,
  catchError,
  exhaustMap,
  filter,
  firstValueFrom,
  from,
  pipe,
  switchMap,
  tap,
} from 'rxjs'
import { ERROR_CODES, clearSessionStorage, toApiError } from '../../shared/api'
import {
  PLATFORM_ROLE_LABELS,
  hasCapability,
  type Capability,
  type PlatformRole,
  type StaffAccount,
} from '../model'
import { AccessApi } from './access-api'

/**
 * `unknown`: the role was not loaded (no session, or the session ended); guards send to sign-in.
 * `ready`: a staff role. `denied`: a session without a moderation role.
 * `unavailable`: the server could not be reached, so nothing is known about the session; guards
 * send to `/unavailable`, where "Try again" reads the role again.
 */
export type AccessStatus = 'unknown' | 'ready' | 'denied' | 'unavailable'

type AccessState = {
  role: PlatformRole | null
  status: AccessStatus
  /** A role error arrived mid-session; the layout shows the access-changed banner (§8.3). */
  accessChanged: boolean
  account: StaffAccount | null
  /** The signed-in user's ID (`GET /api/me`); the roles screen marks their row "You". */
  userId: string | null
  /** URL the user landed on after the guards re-ran; leaving it hides the banner. */
  _accessChangedLandingUrl: string | null
}

const initialState: AccessState = {
  role: null,
  status: 'unknown',
  accessChanged: false,
  account: null,
  userId: null,
  _accessChangedLandingUrl: null,
}

function initialsOf(displayName: string): string {
  return displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

/**
 * The only global store (ARCHITECTURE.md §3, §9). `load()` runs in the app initializer; the
 * access port calls `reloadAfterRoleError()` when a request fails with a role error mid-session.
 */
export const AccessStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ role, account }) => ({
    roleLabel: computed(() => {
      const current = role()
      return current === null ? null : PLATFORM_ROLE_LABELS[current]
    }),
    accountInitials: computed(() => {
      const current = account()
      return current === null ? '' : initialsOf(current.displayName)
    }),
    canReview: computed(() => hasCapability(role(), 'canReview')),
    canPreviewLineage: computed(() => hasCapability(role(), 'canPreviewLineage')),
    canBlock: computed(() => hasCapability(role(), 'canBlock')),
    canResolve: computed(() => hasCapability(role(), 'canResolve')),
    canPurge: computed(() => hasCapability(role(), 'canPurge')),
    canManageRoles: computed(() => hasCapability(role(), 'canManageRoles')),
    canReadAudit: computed(() => hasCapability(role(), 'canReadAudit')),
  })),
  withMethods((store) => {
    const api = inject(AccessApi)
    const router = inject(Router)
    const view = inject(DOCUMENT).defaultView

    const setRole = (role: PlatformRole | null): void => {
      patchState(store, { role, status: role === null ? 'denied' : 'ready' })
    }

    const loadAccount = rxMethod<void>(
      pipe(
        switchMap(() =>
          api.loadAccount().pipe(
            tap(({ account, userId }) => patchState(store, { account, userId })),
            // The name is decoration: without it the footer shows the role badge only.
            catchError(() => EMPTY)
          )
        )
      )
    )

    const reloadAfterRoleError = rxMethod<void>(
      pipe(
        tap(() => patchState(store, { accessChanged: true, _accessChangedLandingUrl: null })),
        exhaustMap(() =>
          api.loadRole().pipe(
            tap((role) => setRole(role)),
            switchMap(() =>
              from(router.navigateByUrl(router.url, { onSameUrlNavigation: 'reload' }))
            ),
            tap(() => patchState(store, { _accessChangedLandingUrl: router.url })),
            // The session ended (the interceptor already went to sign-in) or the server is
            // unreachable: keep the current role and the banner.
            catchError(() => EMPTY)
          )
        )
      )
    )

    return {
      can(capability: Capability): boolean {
        return hasCapability(store.role(), capability)
      },
      setRole,
      setAccount(account: StaffAccount | null): void {
        patchState(store, { account })
      },
      /**
       * Startup (§9): loads the role, then the footer account. Without a session the status stays
       * `unknown`, so the guards of the initial navigation send the user to sign-in. When the
       * server cannot be reached it becomes `unavailable`, which says nothing about the session.
       */
      async load(): Promise<void> {
        let role: PlatformRole | null
        try {
          role = await firstValueFrom(api.loadRole())
        } catch (error) {
          const unauthorized = toApiError(error).code === ERROR_CODES.UNAUTHORIZED
          patchState(store, { status: unauthorized ? 'unknown' : 'unavailable' })
          return
        }
        setRole(role)
        if (role !== null) loadAccount()
      },
      /**
       * Mid-session role error (§8.3): shows the banner, re-reads the role and re-runs the guards
       * on the current URL, so a page the role no longer allows closes. The session is kept.
       */
      reloadAfterRoleError(): void {
        reloadAfterRoleError()
      },
      dismissAccessChanged(): void {
        patchState(store, { accessChanged: false, _accessChangedLandingUrl: null })
      },
      clear(): void {
        clearSessionStorage(view)
        patchState(store, initialState)
      },
    }
  }),
  withHooks((store) => {
    const router = inject(Router)
    const hideBannerOnLeave = rxMethod<void>(
      pipe(
        switchMap(() => router.events),
        filter((event) => event instanceof NavigationEnd),
        tap((event) => {
          const landing = store._accessChangedLandingUrl()
          if (landing !== null && event.urlAfterRedirects !== landing) {
            store.dismissAccessChanged()
          }
        })
      )
    )
    return {
      onInit(): void {
        hideBannerOnLeave()
      },
    }
  })
)
