import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideArrowLeft, lucideLogOut } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmToaster } from '@spartan-ng/helm/sonner'
import { StatePanel } from '../../shared/ui'
import { MAIN_APP_URL, ThemeStore } from '../data'
import { SignOutStore } from '../feature-sign-out'
import { SIGN_IN_COPY } from '../model'

/**
 * `/denied` (m20): a session without a moderation role. "Sign out" lets the user switch accounts
 * (§9.1); this page sits outside the console layout, so it has its own toaster for a failed call.
 */
@Component({
  selector: 'am-access-denied',
  imports: [StatePanel, HlmButton, HlmToaster, NgIcon],
  providers: [SignOutStore, provideIcons({ lucideArrowLeft, lucideLogOut })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-muted/40 flex min-h-svh items-center justify-center p-5' },
  template: `
    <main class="w-full max-w-[30.25rem]">
      <am-state-panel
        [headingLevel]="1"
        kind="denied"
        title="Access denied"
        detail="Your account doesn’t have a moderation role. Ask a platform administrator."
      >
        <a hlmBtn [href]="mainAppUrl">
          <ng-icon name="lucideArrowLeft" aria-hidden="true" data-icon="inline-start" />
          Back to Dash Stack
        </a>
        <button
          hlmBtn
          variant="outline"
          type="button"
          [attr.aria-busy]="signOutStore.isPending() || null"
          (click)="signOutStore.signOut()"
        >
          <ng-icon name="lucideLogOut" aria-hidden="true" data-icon="inline-start" />
          {{ signOutLabel }}
        </button>
      </am-state-panel>
    </main>
    <hlm-toaster [theme]="theme.isDark() ? 'dark' : 'light'" />
  `,
})
export class AccessDenied {
  protected readonly mainAppUrl = inject(MAIN_APP_URL)
  protected readonly theme = inject(ThemeStore)
  protected readonly signOutStore = inject(SignOutStore)
  protected readonly signOutLabel = SIGN_IN_COPY.signOut
}
