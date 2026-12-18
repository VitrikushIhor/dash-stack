import type { PlatformRole } from './platform-role.model'

/** Capability matrix of ARCHITECTURE.md §9 (logic map §1). */
export const CAPABILITIES = [
  'canReview',
  'canPreviewLineage',
  'canBlock',
  'canResolve',
  'canPurge',
  'canManageRoles',
  'canReadAudit',
] as const

export type Capability = (typeof CAPABILITIES)[number]

const SENIOR_AND_ADMIN: readonly PlatformRole[] = ['SENIOR_MODERATOR', 'PLATFORM_ADMIN']
const ADMIN_ONLY: readonly PlatformRole[] = ['PLATFORM_ADMIN']

export const CAPABILITY_ROLES: Record<Capability, readonly PlatformRole[]> = {
  canReview: ['MODERATOR', 'SENIOR_MODERATOR', 'PLATFORM_ADMIN'],
  canPreviewLineage: SENIOR_AND_ADMIN,
  canBlock: SENIOR_AND_ADMIN,
  canResolve: SENIOR_AND_ADMIN,
  canPurge: ADMIN_ONLY,
  canManageRoles: ADMIN_ONLY,
  canReadAudit: ADMIN_ONLY,
}

export function hasCapability(role: PlatformRole | null, capability: Capability): boolean {
  return role !== null && CAPABILITY_ROLES[capability].includes(role)
}
