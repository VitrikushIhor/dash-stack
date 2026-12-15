export type SiteHeaderSearchParams = {
  get: (name: string) => string | null
}

export type SiteHeaderNavItem = {
  label: string
  href: string
  match: (pathname: string, searchParams: SiteHeaderSearchParams) => boolean
  requiresUser?: boolean
}
