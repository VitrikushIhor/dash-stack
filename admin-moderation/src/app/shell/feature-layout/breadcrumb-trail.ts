import type { ActivatedRouteSnapshot } from '@angular/router'
import { BREADCRUMB_DATA_KEY } from '../model'

export type Crumb = { label: string; url: string }

/**
 * Walks the primary route chain and returns one crumb per route whose own config has
 * `data.breadcrumb`. The route config is read instead of `snapshot.data`, because empty-path
 * children inherit their parent's data and would repeat its crumb.
 */
export function breadcrumbTrail(root: ActivatedRouteSnapshot): Crumb[] {
  const crumbs: Crumb[] = []
  const segments: string[] = []
  let route: ActivatedRouteSnapshot | null = root
  while (route) {
    segments.push(...route.url.map((segment) => segment.path))
    const label: unknown = route.routeConfig?.data?.[BREADCRUMB_DATA_KEY]
    if (typeof label === 'string') crumbs.push({ label, url: `/${segments.join('/')}` })
    route = route.firstChild
  }
  return crumbs
}
