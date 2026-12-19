import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideLock, lucideSearch, lucideUser, lucideWifiOff } from '@ng-icons/lucide'
import { HlmCard } from '@spartan-ng/helm/card'

export type StatePanelKind = 'denied' | 'not-found' | 'self-moderation' | 'network-error'

type KindStyle = { icon: string; iconClass: string; role: 'alert' | 'status' }

const KIND_STYLES: Record<StatePanelKind, KindStyle> = {
  denied: { icon: 'lucideLock', iconClass: 'text-muted-foreground', role: 'status' },
  'not-found': { icon: 'lucideSearch', iconClass: 'text-muted-foreground', role: 'status' },
  'self-moderation': { icon: 'lucideUser', iconClass: 'text-warning-foreground', role: 'status' },
  'network-error': { icon: 'lucideWifiOff', iconClass: 'text-destructive', role: 'alert' },
}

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
  template: `
    <section hlmCard class="px-6" [attr.role]="style().role">
      <div class="flex flex-col items-center gap-2.5 px-2 py-4 text-center">
        <span class="bg-muted flex size-11 items-center justify-center rounded-full">
          <ng-icon
            [name]="style().icon"
            class="text-xl"
            [class]="style().iconClass"
            aria-hidden="true"
          />
        </span>
        @if (headingLevel() === 1) {
          <h1 class="text-[1.0625rem] font-semibold">{{ title() }}</h1>
        } @else {
          <h2 class="text-[1.0625rem] font-semibold">{{ title() }}</h2>
        }
        @if (detail()) {
          <p class="text-muted-foreground max-w-[420px] text-sm leading-[1.3125rem]">
            {{ detail() }}
          </p>
        }
        <div class="flex flex-wrap justify-center gap-2 empty:hidden">
          <ng-content />
        </div>
      </div>
    </section>
  `,
})
export class StatePanel {
  readonly kind = input.required<StatePanelKind>()
  readonly title = input.required<string>()
  readonly detail = input<string>()
  /** `1` when the panel replaces the whole page, so the page still has its `h1`. */
  readonly headingLevel = input<1 | 2>(2)

  protected readonly style = computed(() => KIND_STYLES[this.kind()])
}
