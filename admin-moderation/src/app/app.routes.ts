import { Routes } from '@angular/router'
import { canMatchCapability, redirectSignedInUser } from './shell/data'
import { BREADCRUMB_DATA_KEY } from './shell/model'

/**
 * Route skeleton of ARCHITECTURE.md §4. Every route is lazy and guarded by `canMatch` with its
 * capability; a route that does not match redirects to `/` (role lacks it) or `/denied` (no role).
 * Breadcrumbs come from each route's own `data.breadcrumb`.
 */
export const routes: Routes = [
  {
    path: 'sign-in',
    title: 'Sign in · Dash Stack',
    canActivate: [redirectSignedInUser],
    loadComponent: () => import('./shell/feature-sign-in').then((m) => m.SignIn),
  },
  {
    path: 'denied',
    title: 'Access denied · Dash Stack',
    loadComponent: () => import('./shell/feature-access-denied').then((m) => m.AccessDenied),
  },
  {
    path: 'unavailable',
    title: 'Server unavailable · Dash Stack',
    loadComponent: () =>
      import('./shell/feature-server-unavailable').then((m) => m.ServerUnavailable),
  },
  {
    path: '',
    loadComponent: () => import('./shell/feature-layout').then((m) => m.ConsoleLayout),
    children: [
      {
        path: '',
        canMatch: [canMatchCapability('canReview')],
        data: { [BREADCRUMB_DATA_KEY]: 'Find content' },
        children: [
          {
            path: '',
            pathMatch: 'full',
            title: 'Find content · Dash Stack',
            loadComponent: () =>
              import('./domains/content-review/feature-find-content').then((m) => m.FindContent),
          },
          {
            path: 'tests/:testId',
            data: { [BREADCRUMB_DATA_KEY]: 'Test review' },
            children: [
              {
                path: '',
                pathMatch: 'full',
                title: 'Test review · Dash Stack',
                loadComponent: () =>
                  import('./domains/content-review/feature-test-review').then((m) => m.TestReview),
              },
              {
                path: 'lineage',
                canMatch: [canMatchCapability('canPreviewLineage')],
                data: { [BREADCRUMB_DATA_KEY]: 'Lineage block' },
                title: 'Lineage block · Dash Stack',
                loadComponent: () =>
                  import('./domains/lineage-moderation/feature-lineage-block').then(
                    (m) => m.LineageBlock
                  ),
              },
            ],
          },
          {
            path: 'topics/:topicId',
            data: { [BREADCRUMB_DATA_KEY]: 'Topic review' },
            title: 'Topic review · Dash Stack',
            loadComponent: () =>
              import('./domains/content-review/feature-topic-review').then((m) => m.TopicReview),
          },
        ],
      },
      {
        path: 'cases/resolve',
        canMatch: [canMatchCapability('canResolve')],
        data: { [BREADCRUMB_DATA_KEY]: 'Resolve case' },
        title: 'Resolve case · Dash Stack',
        loadComponent: () =>
          import('./domains/moderation-cases/feature-resolve-case').then((m) => m.ResolveCase),
      },
      {
        path: 'deletion',
        canMatch: [canMatchCapability('canPurge')],
        data: { [BREADCRUMB_DATA_KEY]: 'Permanent deletion' },
        title: 'Permanent deletion · Dash Stack',
        loadComponent: () =>
          import('./domains/content-deletion/feature-purge').then((m) => m.PurgeContent),
      },
      {
        path: 'roles',
        canMatch: [canMatchCapability('canManageRoles')],
        data: { [BREADCRUMB_DATA_KEY]: 'Platform roles' },
        title: 'Platform roles · Dash Stack',
        loadComponent: () =>
          import('./domains/platform-admin/feature-roles').then((m) => m.PlatformRoles),
      },
      {
        path: 'audit',
        canMatch: [canMatchCapability('canReadAudit')],
        data: { [BREADCRUMB_DATA_KEY]: 'Audit log' },
        title: 'Audit log · Dash Stack',
        loadComponent: () =>
          import('./domains/platform-admin/feature-audit').then((m) => m.AuditLog),
      },
    ],
  },
  { path: '**', redirectTo: '' },
]
