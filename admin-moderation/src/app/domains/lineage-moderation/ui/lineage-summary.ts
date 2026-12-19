import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideRefreshCw } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCard } from '@spartan-ng/helm/card'
import { LINEAGE_BLOCK_COPY } from '../model'

const SHORT_ID_LENGTH = 8

function shortId(id: string): string {
  return id.length > SHORT_ID_LENGTH ? `${id.slice(0, SHORT_ID_LENGTH)}…` : id
}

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
  template: `
    <section hlmCard class="flex-row flex-wrap items-center justify-between gap-4 px-6">
      <div class="flex min-w-0 flex-col gap-1">
        <p class="text-muted-foreground text-[0.8125rem]">
          {{ copy.lineageOf }}
          <code class="text-foreground font-mono text-xs" [attr.title]="testId()">{{
            shortTestId()
          }}</code>
          · {{ copy.root }}
          <code class="text-foreground font-mono text-xs" [attr.title]="rootLineageId()">{{
            shortRootId()
          }}</code>
        </p>
        <h2 class="text-2xl leading-8 font-bold tracking-tight">
          {{ copy.willBeBlocked(totalTestCount()) }}
        </h2>
        <p class="text-muted-foreground text-sm" aria-live="polite">{{ shownLine() }}</p>
      </div>
      <button hlmBtn type="button" variant="outline" (click)="refresh.emit()">
        <ng-icon name="lucideRefreshCw" aria-hidden="true" />
        {{ copy.refresh }}
      </button>
    </section>
  `,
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
