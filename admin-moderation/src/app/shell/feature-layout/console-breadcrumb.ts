import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { NavigationEnd, Router } from '@angular/router'
import { HlmBreadcrumbImports } from '@spartan-ng/helm/breadcrumb'
import { filter, map } from 'rxjs'
import { breadcrumbTrail } from './breadcrumb-trail'

/** Header breadcrumb built from route `data.breadcrumb`; the last crumb is the current page. */
@Component({
  selector: 'am-console-breadcrumb',
  imports: [HlmBreadcrumbImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './console-breadcrumb.html',
})
export class ConsoleBreadcrumb {
  private readonly router = inject(Router)

  protected readonly trail = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => breadcrumbTrail(this.router.routerState.snapshot.root))
    ),
    { initialValue: breadcrumbTrail(this.router.routerState.snapshot.root) }
  )
}
