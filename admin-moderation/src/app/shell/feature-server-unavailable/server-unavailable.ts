import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { Router } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideRotateCw } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { StatePanel } from '../../shared/ui'
import { AccessStore } from '../data'
import { HOME_PATH, SIGN_IN_COPY, SIGN_IN_ERROR_COPY } from '../model'

/**
 * `/unavailable`: the role could not be read because the server could not be reached, so the
 * session is not known to be over. "Try again" reads the role once more and lets the guards decide
 * where the user belongs; this page stays while the server is still down.
 */
@Component({
  selector: 'am-server-unavailable',
  imports: [StatePanel, HlmButton, NgIcon],
  providers: [provideIcons({ lucideRotateCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-muted/40 flex min-h-svh items-center justify-center p-5' },
  template: `
    <main class="w-full max-w-[30.25rem]">
      <am-state-panel
        [headingLevel]="1"
        kind="network-error"
        [title]="copy.title"
        [detail]="copy.detail"
      >
        <button hlmBtn type="button" (click)="retry()">
          <ng-icon name="lucideRotateCw" aria-hidden="true" data-icon="inline-start" />
          {{ tryAgainLabel }}
        </button>
      </am-state-panel>
    </main>
  `,
})
export class ServerUnavailable {
  private readonly access = inject(AccessStore)
  private readonly router = inject(Router)

  protected readonly copy = SIGN_IN_ERROR_COPY.unreachable
  protected readonly tryAgainLabel = SIGN_IN_COPY.tryAgain

  protected async retry(): Promise<void> {
    await this.access.load()
    if (this.access.status() !== 'unavailable') await this.router.navigateByUrl(HOME_PATH)
  }
}
