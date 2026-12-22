import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { NavigationEnd, Router, RouterLink } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideChevronsUpDown,
  lucideCircleCheck,
  lucideList,
  lucideLogOut,
  lucideSearch,
  lucideShield,
  lucideTrash2,
} from '@ng-icons/lucide'
import { HlmBadgeImports } from '@spartan-ng/helm/badge'
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu'
import { HlmSidebarImports } from '@spartan-ng/helm/sidebar'
import { filter, map } from 'rxjs'
import { AccessStore } from '../data'
import { NAV_GROUPS, visibleNavGroups, type NavItem } from '../model'

function isItemActive(item: NavItem, url: string): boolean {
  const path = url.split(/[?#]/)[0] ?? url
  if (path === item.path) return true
  return [item.path, ...(item.alsoActiveOn ?? [])]
    .filter((prefix) => prefix !== '/')
    .some((prefix) => path.startsWith(`${prefix}/`) || path === prefix)
}

/** Console sidebar (m01–m03): brand, navigation filtered by role, account footer. */
@Component({
  selector: 'am-console-sidebar',
  imports: [RouterLink, NgIcon, HlmSidebarImports, HlmBadgeImports, HlmDropdownMenuImports],
  providers: [
    provideIcons({
      lucideChevronsUpDown,
      lucideCircleCheck,
      lucideList,
      lucideLogOut,
      lucideSearch,
      lucideShield,
      lucideTrash2,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './console-sidebar.html',
})
export class ConsoleSidebar {
  protected readonly access = inject(AccessStore)
  private readonly router = inject(Router)

  /** "Sign out" in the account menu; the layout runs `POST /api/auth/logout` (§9.1). */
  readonly signOut = output()

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  )

  protected readonly groups = computed(() =>
    visibleNavGroups(NAV_GROUPS, (capability) => this.access.can(capability))
  )

  protected isActive(item: NavItem): boolean {
    return isItemActive(item, this.url())
  }
}
