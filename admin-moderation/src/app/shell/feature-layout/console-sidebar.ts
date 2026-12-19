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
  template: `
    <hlm-sidebar
      srOnlySheetTitle="Console navigation"
      srOnlySheetDescription="Dash Stack · Learning moderation"
    >
      <hlm-sidebar-header>
        <div class="flex items-center gap-2.5 p-2">
          <span
            class="bg-sidebar-primary text-sidebar-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-lg"
          >
            <ng-icon name="lucideShield" class="text-lg" aria-hidden="true" />
          </span>
          <span class="flex flex-col leading-tight">
            <strong class="text-sm font-semibold">Dash Stack</strong>
            <span class="text-muted-foreground text-xs">Learning moderation</span>
          </span>
        </div>
      </hlm-sidebar-header>

      <hlm-sidebar-content>
        <nav aria-label="Main" class="flex flex-col">
          @for (group of groups(); track group.label) {
            <div hlmSidebarGroup class="py-1">
              <div hlmSidebarGroupLabel>{{ group.label }}</div>
              <ul hlmSidebarMenu class="gap-0.5">
                @for (item of group.items; track item.path) {
                  @let active = isActive(item);
                  <li hlmSidebarMenuItem>
                    <a
                      hlmSidebarMenuButton
                      [routerLink]="item.path"
                      [isActive]="active"
                      [attr.aria-current]="active ? 'page' : null"
                      class="data-active:font-semibold"
                    >
                      <ng-icon
                        [name]="item.icon"
                        aria-hidden="true"
                        [class.text-sidebar-primary]="active"
                      />
                      <span>{{ item.label }}</span>
                    </a>
                  </li>
                }
              </ul>
            </div>
          }
        </nav>
      </hlm-sidebar-content>

      <hlm-sidebar-footer class="border-sidebar-border border-t">
        <ul hlmSidebarMenu>
          <li hlmSidebarMenuItem>
            <button
              hlmSidebarMenuButton
              size="lg"
              type="button"
              aria-label="Account menu"
              side="top"
              align="start"
              [hlmDropdownMenuTrigger]="accountMenu"
            >
              <span
                class="bg-sidebar-accent flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold"
                aria-hidden="true"
              >
                @if (access.accountInitials()) {
                  {{ access.accountInitials() }}
                } @else {
                  <ng-icon name="lucideShield" />
                }
              </span>
              <span class="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                @if (access.account(); as account) {
                  <strong class="truncate text-sm font-semibold">{{ account.displayName }}</strong>
                }
                @if (access.roleLabel(); as roleLabel) {
                  <span hlmBadge class="bg-primary/10 text-primary rounded-md font-semibold">
                    {{ roleLabel }}
                  </span>
                }
              </span>
              <ng-icon name="lucideChevronsUpDown" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </hlm-sidebar-footer>
    </hlm-sidebar>

    <ng-template #accountMenu>
      <hlm-dropdown-menu class="min-w-56">
        <button hlmDropdownMenuItem (triggered)="signOut.emit()">
          <ng-icon name="lucideLogOut" aria-hidden="true" />
          Sign out
        </button>
      </hlm-dropdown-menu>
    </ng-template>
  `,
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
