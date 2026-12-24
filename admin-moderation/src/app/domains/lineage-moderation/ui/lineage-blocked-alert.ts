import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleAlert, lucideCircleCheck } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'
import { LINEAGE_BLOCK_COPY } from '../model'

/** `blockedTestCount > 0` (m09): a new block is rejected until the open case is resolved. */
@Component({
  selector: 'am-lineage-blocked-alert',
  imports: [NgIcon, RouterLink, HlmAlertImports, HlmButton],
  providers: [provideIcons({ lucideCircleAlert, lucideCircleCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './lineage-blocked-alert.html',
})
export class LineageBlockedAlert {
  readonly blockedTestCount = input.required<number>()
  /** Router path of "Resolve a case…", or `null` when the role cannot resolve cases. */
  readonly resolveCasePath = input<string | null>(null)

  protected readonly copy = LINEAGE_BLOCK_COPY
}
