import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  computed,
  inject,
  viewChild,
} from '@angular/core'
import { RouterOutlet } from '@angular/router'
import {
  HlmSidebarImports,
  HlmSidebarService,
  provideHlmSidebarConfig,
} from '@spartan-ng/helm/sidebar'
import { HlmToaster } from '@spartan-ng/helm/sonner'
import { AccessStore, ThemeStore } from '../data'
import { SKIP_TO_CONTENT_LABEL } from '../model'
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
  templateUrl: './console-layout.html',
})
export class ConsoleLayout {
  protected readonly theme = inject(ThemeStore)
  protected readonly access = inject(AccessStore)
  private readonly sidebar = inject(HlmSidebarService)
  private readonly signOutStore = inject(SignOutStore)

  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main')
  protected readonly skipLabel = SKIP_TO_CONTENT_LABEL

  protected readonly sidebarExpanded = computed(() =>
    this.sidebar.isMobile() ? this.sidebar.openMobile() : this.sidebar.open()
  )

  /** The skip link moves focus itself: `#am-main` would resolve against `<base href>`. */
  protected skipToContent(event: Event): void {
    event.preventDefault()
    this.main().nativeElement.focus()
  }

  /** Account menu "Sign out" (§9.1). */
  protected signOut(): void {
    this.signOutStore.signOut()
  }
}
