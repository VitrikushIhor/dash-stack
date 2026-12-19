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
  template: `
    <div hlmAlert class="bg-destructive/10 border-destructive/20">
      <ng-icon class="text-destructive" name="lucideCircleAlert" aria-hidden="true" />
      <p hlmAlertTitle class="text-destructive font-semibold">{{ message().title }}</p>
      @if (message().detail || isNetwork() || resolveLink()) {
        <div class="col-start-2 flex flex-col items-start gap-2.5">
          @if (message().detail; as detail) {
            <p hlmAlertDescription class="text-foreground text-[0.8125rem]">{{ detail }}</p>
          }
          @if (isNetwork()) {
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
          } @else if (resolveLink(); as path) {
            <a hlmBtn variant="outline" size="sm" class="bg-card" [routerLink]="path">
              <ng-icon name="lucideCircleCheck" aria-hidden="true" />
              {{ copy.resolveCase }}
            </a>
          }
        </div>
      }
    </div>
  `,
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
