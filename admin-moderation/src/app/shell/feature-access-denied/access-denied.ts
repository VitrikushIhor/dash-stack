import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideArrowLeft } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { StatePanel } from '../../shared/ui'
import { MAIN_APP_URL } from '../data'

/** `/denied` (m20): a session without a moderation role. AM2-F3 adds "Sign out". */
@Component({
  selector: 'am-access-denied',
  imports: [StatePanel, HlmButton, NgIcon],
  providers: [provideIcons({ lucideArrowLeft })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-muted/40 flex min-h-svh items-center justify-center p-5' },
  template: `
    <main class="w-full max-w-[30.25rem]">
      <am-state-panel
        kind="denied"
        title="Access denied"
        detail="Your account doesn’t have a moderation role. Ask a platform administrator."
      >
        <a hlmBtn [href]="mainAppUrl">
          <ng-icon name="lucideArrowLeft" aria-hidden="true" data-icon="inline-start" />
          Back to Dash Stack
        </a>
      </am-state-panel>
    </main>
  `,
})
export class AccessDenied {
  protected readonly mainAppUrl = inject(MAIN_APP_URL)
}
