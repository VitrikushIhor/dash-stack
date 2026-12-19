import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleAlert, lucideRefreshCw } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'
import {
  PLATFORM_ROLES_COPY,
  ROLE_ERROR_COPY,
  type RoleErrorCopy,
  type RoleErrorState,
} from '../model'

/**
 * Error inside a role dialog (m18), `role="alert"`. A revision conflict offers "Reload"; a network
 * failure offers Retry (same idempotency key).
 */
@Component({
  selector: 'am-role-error-alert',
  imports: [NgIcon, HlmAlertImports, HlmButton],
  providers: [provideIcons({ lucideCircleAlert, lucideRefreshCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div hlmAlert class="bg-destructive/10 border-destructive/20">
      <ng-icon class="text-destructive" name="lucideCircleAlert" aria-hidden="true" />
      <p hlmAlertTitle class="text-destructive font-semibold">{{ message().title }}</p>
      @if (message().detail || action()) {
        <div class="col-start-2 flex flex-col items-start gap-2.5">
          @if (message().detail; as detail) {
            <p hlmAlertDescription class="text-foreground text-[0.8125rem]">{{ detail }}</p>
          }
          @switch (action()) {
            @case ('reload') {
              <button
                hlmBtn
                type="button"
                variant="outline"
                size="sm"
                class="bg-card"
                (click)="reload.emit()"
              >
                <ng-icon name="lucideRefreshCw" aria-hidden="true" />
                {{ copy.reload }}
              </button>
            }
            @case ('retry') {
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
          }
        </div>
      }
    </div>
  `,
})
export class RoleErrorAlert {
  readonly state = input.required<RoleErrorState>()

  readonly reload = output()
  readonly retry = output()

  protected readonly copy = PLATFORM_ROLES_COPY
  protected readonly message = computed((): RoleErrorCopy => ROLE_ERROR_COPY[this.state()])
  protected readonly action = computed(() => {
    switch (this.state()) {
      case 'revision-conflict':
        return 'reload'
      case 'network':
        return 'retry'
      default:
        return null
    }
  })
}
