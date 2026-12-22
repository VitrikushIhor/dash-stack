import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideRefreshCw } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCard } from '@spartan-ng/helm/card'
import { LINEAGE_BLOCK_COPY } from '../model'
import { shortId } from './lineage-summary.model'

/**
 * Impact summary (m08, m09): "N tests will be blocked", then "M shown · more on next pages" until
 * the last page, and "M shown · K hidden" after it. Refresh starts the preview again at page 1.
 */
@Component({
  selector: 'am-lineage-summary',
  imports: [NgIcon, HlmButton, HlmCard],
  providers: [provideIcons({ lucideRefreshCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './lineage-summary.html',
})
export class LineageSummary {
  readonly testId = input.required<string>()
  readonly rootLineageId = input.required<string>()
  readonly totalTestCount = input.required<number>()
  readonly shownCount = input.required<number>()
  /** `null` until the last page is loaded. */
  readonly hiddenCount = input.required<number | null>()
  readonly refresh = output()

  protected readonly copy = LINEAGE_BLOCK_COPY
  protected readonly shortTestId = computed(() => shortId(this.testId()))
  protected readonly shortRootId = computed(() => shortId(this.rootLineageId()))
  protected readonly shownLine = computed(() => {
    const hidden = this.hiddenCount()
    return hidden === null
      ? this.copy.shownWithMore(this.shownCount())
      : this.copy.shownWithHidden(this.shownCount(), hidden)
  })
}
