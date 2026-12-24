import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core'
import { RouterLink } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideCircleAlert,
  lucideCircleCheck,
  lucideRefreshCw,
  lucideTriangleAlert,
} from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'
import { BLOCK_LINEAGE_COPY, BLOCK_LINEAGE_ERROR_COPY, type BlockLineageErrorState } from '../model'

/**
 * Error inside the block dialog (m11), `role="alert"`. A changed lineage is a warning with
 * "Refresh preview"; a network failure offers Retry; already blocked links to "Resolve a case…".
 */
@Component({
  selector: 'am-block-lineage-alert',
  imports: [NgIcon, RouterLink, HlmAlertImports, HlmButton],
  providers: [
    provideIcons({ lucideCircleAlert, lucideCircleCheck, lucideRefreshCw, lucideTriangleAlert }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './block-lineage-alert.html',
})
export class BlockLineageAlert {
  readonly state = input.required<BlockLineageErrorState>()
  /** Router path of "Resolve a case…", or `null` when the role cannot resolve cases. */
  readonly resolveCasePath = input<string | null>(null)

  readonly refresh = output()
  readonly retry = output()

  protected readonly copy = BLOCK_LINEAGE_COPY
  protected readonly message = computed(() => BLOCK_LINEAGE_ERROR_COPY[this.state()])
  protected readonly isWarning = computed(() => this.state() === 'changed')
}
