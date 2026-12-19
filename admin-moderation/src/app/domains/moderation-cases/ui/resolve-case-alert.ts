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
  template: `
    <div hlmAlert class="bg-destructive/10 border-destructive/20">
      <ng-icon class="text-destructive" name="lucideCircleAlert" aria-hidden="true" />
      <p hlmAlertTitle class="text-destructive font-semibold">{{ message().title }}</p>
      @if (message().detail || isNetwork()) {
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
          }
        </div>
      }
    </div>
  `,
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
