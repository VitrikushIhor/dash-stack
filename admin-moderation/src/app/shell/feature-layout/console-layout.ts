import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { RouterOutlet } from '@angular/router'
import {
  HlmSidebarImports,
  HlmSidebarService,
  provideHlmSidebarConfig,
} from '@spartan-ng/helm/sidebar'
import { HlmToaster } from '@spartan-ng/helm/sonner'
import { AccessStore, ThemeStore } from '../data'
import { SignOutStore } from '../feature-sign-out'
import { AccessChangedBanner } from './access-changed-banner'
import { ConsoleBreadcrumb } from './console-breadcrumb'
import { ConsoleSidebar } from './console-sidebar'
import { ThemeMenu } from './theme-menu'

/**
 * Console shell (m01–m03, m22): sidebar, header with toggle, breadcrumb and theme menu, the
 * access-lost banner (§8.3), the routed page and the toaster. Below 768 px the sidebar is an off-canvas sheet.
 */
@Component({
  selector: 'am-console-layout',
  imports: [
    RouterOutlet,
    HlmSidebarImports,
    HlmToaster,
    ConsoleSidebar,
    ConsoleBreadcrumb,
    ThemeMenu,
    AccessChangedBanner,
  ],
  providers: [
    // The console's own cookie, so toggling here does not collapse the main app's sidebar.
    provideHlmSidebarConfig({
      sidebarCookieName: 'am_sidebar_state',
      closeMobileSidebarOnMenuButtonClick: true,
    }),
    HlmSidebarService,
    SignOutStore,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div hlmSidebarWrapper>
      <am-console-sidebar (signOut)="signOut()" />
      <div class="bg-muted/40 flex min-h-svh min-w-0 flex-1 flex-col">
        <header
          class="bg-background border-border sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b px-4 lg:px-6"
        >
          <!-- eslint-disable-next-line @angular-eslint/template/elements-content -- hlmSidebarTrigger renders its icon and label -->
          <button
            hlmSidebarTrigger
            srOnlyText="Toggle sidebar"
            class="aria-expanded:hover:bg-muted aria-expanded:bg-transparent"
            [attr.aria-expanded]="sidebarExpanded()"
          ></button>
          <span class="bg-border h-5 w-px" aria-hidden="true"></span>
          <am-console-breadcrumb class="min-w-0" />
          <am-theme-menu class="ms-auto" />
        </header>
        <main class="w-full max-w-[67.5rem] px-5 pt-6 pb-10 lg:px-8 lg:pt-7 lg:pb-12">
          @if (access.accessChanged()) {
            <am-access-changed-banner class="mb-5" />
          }
          <router-outlet />
        </main>
      </div>
    </div>
    <hlm-toaster [theme]="theme.isDark() ? 'dark' : 'light'" />
  `,
})
export class ConsoleLayout {
  protected readonly theme = inject(ThemeStore)
  protected readonly access = inject(AccessStore)
  private readonly sidebar = inject(HlmSidebarService)
  private readonly signOutStore = inject(SignOutStore)

  protected readonly sidebarExpanded = computed(() =>
    this.sidebar.isMobile() ? this.sidebar.openMobile() : this.sidebar.open()
  )

  /** Account menu "Sign out" (§9.1). */
  protected signOut(): void {
    this.signOutStore.signOut()
  }
}
