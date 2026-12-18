import { Routes } from '@angular/router'

export const routes: Routes = [
  {
    path: 'demo',
    loadComponent: () => import('./shell/feature-token-demo/token-demo').then((m) => m.TokenDemo),
  },
]
