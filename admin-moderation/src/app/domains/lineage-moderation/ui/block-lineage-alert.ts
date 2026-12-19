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
  template: `
    <div
      hlmAlert
      class="bg-destructive/10 border-destructive/20 data-warning:bg-warning/20 data-warning:border-warning/30"
      [attr.data-warning]="isWarning() || null"
    >
      <ng-icon
        class="text-destructive in-data-warning:text-warning-foreground"
        [name]="isWarning() ? 'lucideTriangleAlert' : 'lucideCircleAlert'"
        aria-hidden="true"
      />
      <p
        hlmAlertTitle
        class="text-destructive in-data-warning:text-warning-foreground font-semibold"
      >
        {{ message().title }}
      </p>
      <div class="col-start-2 flex flex-col items-start gap-2.5">
        <p hlmAlertDescription class="text-foreground text-[0.8125rem]">{{ message().detail }}</p>
        @switch (state()) {
          @case ('changed') {
            <button
              hlmBtn
              type="button"
              variant="outline"
              size="sm"
              class="bg-card"
              (click)="refresh.emit()"
            >
              <ng-icon name="lucideRefreshCw" aria-hidden="true" />
              {{ copy.refreshPreview }}
            </button>
          }
          @case ('network') {
            <button
              hlmBtn
              type="button"
              variant="outline"
              size="sm"
              class="bg-card"
              (click)="retry.emit()"
            >
              <ng-icon name="lucideRefreshCw" aria-hidden="true" />
              {{ copy.retry }}
            </button>
          }
          @case ('already-blocked') {
            @if (resolveCasePath(); as path) {
              <a hlmBtn variant="outline" size="sm" class="bg-card" [routerLink]="path">
                <ng-icon name="lucideCircleCheck" aria-hidden="true" />
                {{ copy.resolveCase }}
              </a>
            }
          }
        }
      </div>
    </div>
  `,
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
