import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleAlert, lucideRefreshCw } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'
import { RESOLVE_CASE_COPY, RESOLVE_CASE_ERROR_COPY, type ResolveCaseErrorState } from '../model'

/** Error inside the resolve dialog (m14), `role="alert"`. A network failure offers Retry. */
@Component({
  selector: 'am-resolve-case-alert',
  imports: [NgIcon, HlmAlertImports, HlmButton],
  providers: [provideIcons({ lucideCircleAlert, lucideRefreshCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './resolve-case-alert.html',
})
export class ResolveCaseAlert {
  readonly state = input.required<ResolveCaseErrorState>()

  readonly retry = output()

  protected readonly copy = RESOLVE_CASE_COPY
  protected readonly message = computed(
    (): { title: string; detail?: string } => RESOLVE_CASE_ERROR_COPY[this.state()]
  )
  protected readonly isNetwork = computed(() => this.state() === 'network')
}
