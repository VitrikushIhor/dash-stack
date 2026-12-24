import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideEye } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCard } from '@spartan-ng/helm/card'
import { LINEAGE_BLOCK_COPY } from '../model'

/**
 * A page that came back empty but has a next one (m09): self-moderation filtering hid its tests.
 * It always offers "Load more"; it is never the empty state.
 */
@Component({
  selector: 'am-lineage-empty-page',
  imports: [NgIcon, HlmButton, HlmCard],
  providers: [provideIcons({ lucideEye })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './lineage-empty-page.html',
})
export class LineageEmptyPage {
  readonly pending = input(false)
  readonly loadMore = output()

  protected readonly copy = LINEAGE_BLOCK_COPY
}
