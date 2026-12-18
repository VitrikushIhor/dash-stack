import { computed } from '@angular/core'
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals'
import { PLATFORM_ROLE_LABELS, hasCapability, type Capability, type PlatformRole } from '../model'

export type AccessStatus = 'unknown' | 'ready' | 'denied'

/** The signed-in staff account shown in the sidebar footer. */
export type StaffAccount = { displayName: string }

type AccessState = {
  role: PlatformRole | null
  status: AccessStatus
  accessChanged: boolean
  account: StaffAccount | null
}

const initialState: AccessState = {
  role: null,
  status: 'unknown',
  accessChanged: false,
  account: null,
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
 * The only global store (ARCHITECTURE.md §3, §9). AM2-F2 loads the role on startup with
 * `setRole`; until then the role stays `null` and every guarded route redirects to `/denied`.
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
  withMethods((store) => ({
    can(capability: Capability): boolean {
      return hasCapability(store.role(), capability)
    },
    setRole(role: PlatformRole | null): void {
      patchState(store, { role, status: role === null ? 'denied' : 'ready' })
    },
    setAccount(account: StaffAccount | null): void {
      patchState(store, { account })
    },
    /** Marks a mid-session role error. AM2-F2 adds re-reading the role and the banner. */
    markAccessChanged(): void {
      patchState(store, { accessChanged: true })
    },
    clear(): void {
      patchState(store, initialState)
    },
  }))
)
