import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core'
import { RouterLink } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleAlert, lucideCircleCheck, lucideRefreshCw } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'
import { PURGE_COPY, PURGE_ERROR_COPY, type PurgeErrorCopy, type PurgeErrorState } from '../model'

/**
 * Error inside the delete dialog (m16), `role="alert"`. A network failure offers Retry; content
 * under moderation links to "Resolve case…" when the role can resolve cases.
 */
@Component({
  selector: 'am-purge-content-alert',
  imports: [NgIcon, RouterLink, HlmAlertImports, HlmButton],
  providers: [provideIcons({ lucideCircleAlert, lucideCircleCheck, lucideRefreshCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './purge-content-alert.html',
})
export class PurgeContentAlert {
  readonly state = input.required<PurgeErrorState>()
  /** Router path of "Resolve case…", or `null` when the role cannot resolve cases. */
  readonly resolveCasePath = input<string | null>(null)

  readonly retry = output()

  protected readonly copy = PURGE_COPY
  protected readonly message = computed((): PurgeErrorCopy => PURGE_ERROR_COPY[this.state()])
  protected readonly isNetwork = computed(() => this.state() === 'network')
  protected readonly resolveLink = computed(() =>
    this.state() === 'under-moderation' ? this.resolveCasePath() : null
  )
}
