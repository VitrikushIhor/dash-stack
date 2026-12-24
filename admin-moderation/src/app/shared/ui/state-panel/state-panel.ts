import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideLock, lucideSearch, lucideUser, lucideWifiOff } from '@ng-icons/lucide'
import { HlmCard } from '@spartan-ng/helm/card'
import { StatePanelKind, KIND_STYLES } from './state-panel.model'

/**
 * Full-card state for a screen that cannot show its content (m05, m20). The domain passes the
 * README copy as `title` and `detail`; actions (Back, Retry…) are projected under the text.
 */
@Component({
  selector: 'am-state-panel',
  imports: [NgIcon, HlmCard],
  providers: [provideIcons({ lucideLock, lucideSearch, lucideUser, lucideWifiOff })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './state-panel.html',
})
export class StatePanel {
  readonly kind = input.required<StatePanelKind>()
  readonly title = input.required<string>()
  readonly detail = input<string>()
  /** `1` when the panel replaces the whole page, so the page still has its `h1`. */
  readonly headingLevel = input<1 | 2>(2)

  protected readonly style = computed(() => KIND_STYLES[this.kind()])
}
