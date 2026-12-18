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
  template: `
    <nav hlmBreadcrumb aria-label="Breadcrumb">
      <ol hlmBreadcrumbList class="gap-1.5 sm:gap-1.5">
        @for (crumb of trail(); track crumb.url; let last = $last) {
          <li hlmBreadcrumbItem>
            @if (last) {
              <span hlmBreadcrumbPage class="font-medium">{{ crumb.label }}</span>
            } @else {
              <a hlmBreadcrumbLink [link]="crumb.url">{{ crumb.label }}</a>
            }
          </li>
          @if (!last) {
            <li hlmBreadcrumbSeparator></li>
          }
        }
      </ol>
    </nav>
  `,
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
